import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnalysisDataError,
  ANALYSIS_STATUS,
  analysisRepository,
  findLatestAnalysisForAudio,
  getAnalysis,
  getAnalysisJob,
  getAnalysisStatusLabel,
  isAnalysisBusy,
  listAnalysisNotes,
  mapAnalysisNotesResponse,
  mapAnalysisResponse,
  normalizeAnalysisStatus,
  startAudioAnalysis
} from "../../../entities/analysis/index.js";
import {
  NetworkRequestError,
  RequestTimeoutError
} from "../../../shared/api/httpClient.js";

const POLL_DELAYS_MS = [1200, 1800, 2500, 3500, 5000];
const MAX_POLL_MS = 5 * 60 * 1000;
const MAX_NETWORK_ERRORS = 3;

export const ANALYSIS_CONFLICT_MESSAGE =
  "El backend ya tiene un análisis en ejecución para este audio, pero este navegador no conserva su identificador. " +
  "Espera unos segundos a que termine y vuelve a intentarlo.";

export class AnalysisPollingTimeoutError extends Error {
  constructor() {
    super("El análisis sigue en ejecución después de 5 minutos. Puedes reintentar la consulta sin volver a procesar el audio.");
    this.name = "AnalysisPollingTimeoutError";
  }
}

export class AnalysisRetryError extends Error {
  constructor(cause, attempts) {
    super(`No se pudo consultar el análisis después de ${attempts} errores transitorios. ${cause.message}`, {
      cause
    });
    this.name = "AnalysisRetryError";
    this.status = cause.status;
  }
}

export class AnalysisNotesFetchError extends Error {
  constructor(cause) {
    super(`El análisis terminó, pero no se pudieron recuperar sus notas: ${cause.message}`, { cause });
    this.name = "AnalysisNotesFetchError";
    this.status = cause.status;
  }
}

export class AnalysisNotesDataError extends AnalysisDataError {
  constructor(cause) {
    super(`El endpoint de notas devolvió datos inválidos: ${cause.message}`);
    this.name = "AnalysisNotesDataError";
  }
}

function initialStatus(audioFileId) {
  if (!audioFileId) return ANALYSIS_STATUS.NO_AUDIO;
  const reference = analysisRepository.get(audioFileId);
  if (reference?.status === ANALYSIS_STATUS.CANCELLED) return ANALYSIS_STATUS.CANCELLED;
  return reference?.analysisId ? ANALYSIS_STATUS.LOADING : ANALYSIS_STATUS.IDLE;
}

function pollDelay(attempt) {
  const index = Math.min(Math.max(0, attempt), POLL_DELAYS_MS.length - 1);
  return POLL_DELAYS_MS[index];
}

function describeRequestError(error, fallback) {
  if (error?.name === "AnalysisDataError") return error.message;
  if (error?.name === "AnalysisNotesFetchError") return error.message;
  if (error?.name === "AnalysisNotesDataError") return error.message;
  if (error?.name === "AnalysisRetryError") return error.message;
  if (error?.name === "RequestTimeoutError") {
    return `${error.message} Inténtalo nuevamente.`;
  }
  if (error?.name === "AnalysisPollingTimeoutError") return error.message;
  if (error?.status === 401) {
    return "La sesión expiró. Inicia sesión nuevamente para consultar el análisis.";
  }
  if (error?.status === 403) {
    return "No tienes permiso para consultar este análisis.";
  }
  if (error?.status === 404) {
    return "No se encontró el análisis en el backend. Puede haber sido eliminado.";
  }
  if (error?.status === 409) {
    return "El backend rechazó la consulta por un conflicto. Verifica la referencia del análisis e inténtalo nuevamente.";
  }
  if (error?.status === 422) {
    return "El backend rechazó la solicitud de análisis o consulta (HTTP 422). Verifica el audio y vuelve a intentarlo.";
  }
  if (error?.status >= 500) {
    return "El backend no pudo completar la operación. Se agotaron los reintentos disponibles; inténtalo más tarde.";
  }
  return error?.message || fallback;
}

export async function startOrRecoverAnalysis({
  audioFileId,
  accessToken,
  localReference,
  startRequest = startAudioAnalysis,
  findRemote = null
}) {
  try {
    const started = await startRequest(audioFileId, accessToken);
    if (!started?.analysis_id) {
      throw new AnalysisDataError("El backend no devolvió el identificador del análisis.");
    }

    return {
      kind: "started",
      reference: {
        analysisId: String(started.analysis_id),
        jobId: started.job_id ? String(started.job_id) : "",
        status: started.status || ANALYSIS_STATUS.PENDING
      }
    };
  } catch (error) {
    if (error?.status !== 409) throw error;
    if (localReference?.analysisId) {
      return { kind: "recovered", reference: localReference };
    }
    if (findRemote) {
      try {
        const remote = await findRemote(audioFileId, accessToken);
        if (remote?.analysisId) return { kind: "recovered", reference: remote };
      } catch {
        // Sin progreso disponible: se informa el conflicto.
      }
    }
    return { kind: "conflict" };
  }
}

function isAbortError(error, signal) {
  return signal?.aborted || error?.name === "AbortError";
}

function createAbortError() {
  const error = new Error("La solicitud fue cancelada.");
  error.name = "AbortError";
  return error;
}

function isTransientError(error) {
  if (
    error?.name === "RequestTimeoutError"
    || error instanceof NetworkRequestError
  ) {
    return true;
  }
  if (
    error?.name === "AnalysisNotesFetchError"
    && (
      error.cause?.name === "RequestTimeoutError"
      || error.cause instanceof NetworkRequestError
    )
  ) {
    return true;
  }
  return error?.status === 408 || error?.status === 429 || error?.status >= 500;
}

function findCausedByName(error, name) {
  let current = error;
  while (current) {
    if (current.name === name) return current;
    current = current.cause;
  }
  return null;
}

async function defaultWait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pollAnalysis({
  reference,
  accessToken,
  signal,
  onStatus = () => {},
  onAttempt = () => {},
  getJob = getAnalysisJob,
  getResult = getAnalysis,
  getNotes = listAnalysisNotes,
  wait = defaultWait,
  now = Date.now,
  maxDurationMs = MAX_POLL_MS,
  maxTransientErrors = MAX_NETWORK_ERRORS,
  onNotesStatus = () => {}
}) {
  const startedAt = now();
  let attempt = 0;
  let transientErrors = 0;

  while (true) {
    if (signal?.aborted) throw createAbortError();
    if (now() - startedAt >= maxDurationMs) throw new AnalysisPollingTimeoutError();

    try {
      if (reference.jobId) {
        const job = await getJob(reference.jobId, accessToken, { signal });
        if (signal?.aborted) throw createAbortError();
        const jobStatus = normalizeAnalysisStatus(job?.status);
        if (jobStatus === ANALYSIS_STATUS.INVALID) {
          throw new AnalysisDataError("El backend devolvió un estado de trabajo no reconocido.");
        }
        if (jobStatus === ANALYSIS_STATUS.FAILED) {
          return {
            status: ANALYSIS_STATUS.FAILED,
            errorMessage: job?.error_message || "El backend reportó que el análisis falló."
          };
        }
        if (jobStatus !== ANALYSIS_STATUS.COMPLETED) {
          onStatus(jobStatus);
          attempt += 1;
          onAttempt(attempt);
          await wait(pollDelay(attempt));
          continue;
        }
      }

      const rawAnalysis = await getResult(reference.analysisId, accessToken, { signal });
      if (signal?.aborted) throw createAbortError();
      const mapped = mapAnalysisResponse(rawAnalysis);
      if (mapped.status === ANALYSIS_STATUS.FAILED) {
        return {
          status: ANALYSIS_STATUS.FAILED,
          analysis: mapped,
          errorMessage: mapped.errorMessage || "El backend reportó que el análisis falló."
        };
      }
      if (mapped.status === ANALYSIS_STATUS.COMPLETED) {
        if (mapped.notesState === "loaded") {
          onNotesStatus("ready");
          return { status: ANALYSIS_STATUS.COMPLETED, analysis: mapped };
        }

        onNotesStatus("loading");
        let notesPayload;
        try {
          notesPayload = await getNotes(reference.analysisId, accessToken, { signal });
        } catch (error) {
          if (isAbortError(error, signal)) throw createAbortError();
          throw new AnalysisNotesFetchError(error);
        }
        if (signal?.aborted) throw createAbortError();

        let mappedNotes;
        try {
          mappedNotes = mapAnalysisNotesResponse(notesPayload, { analysisId: mapped.id });
        } catch (error) {
          if (error instanceof AnalysisDataError) throw new AnalysisNotesDataError(error);
          throw error;
        }
        onNotesStatus("ready");
        return {
          status: ANALYSIS_STATUS.COMPLETED,
          analysis: { ...mapped, ...mappedNotes }
        };
      }

      onStatus(mapped.status);
      attempt += 1;
      onAttempt(attempt);
      await wait(pollDelay(attempt));
    } catch (error) {
      if (isAbortError(error, signal)) throw createAbortError();
      if (error?.name === "AnalysisDataError") throw error;
      if (!isTransientError(error)) throw error;

      transientErrors += 1;
      if (transientErrors >= maxTransientErrors) {
        if (error?.name === "RequestTimeoutError") throw error;
        throw new AnalysisRetryError(error, transientErrors);
      }

      attempt += 1;
      onAttempt(attempt);
      await wait(Math.round(pollDelay(attempt) * 1.2));
    }
  }
}

export function useAnalysis({ audioFileId, accessToken }) {
  const [status, setStatus] = useState(() => initialStatus(audioFileId));
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState("");
  const [reference, setReference] = useState(() => analysisRepository.get(audioFileId));
  const [pollCount, setPollCount] = useState(0);
  const [notesStatus, setNotesStatus] = useState("idle");

  const mountedRef = useRef(true);
  const audioFileIdRef = useRef(audioFileId);
  const accessTokenRef = useRef(accessToken);
  const runIdRef = useRef(0);
  const controllerRef = useRef(null);
  const timerRef = useRef(null);
  const waitResolveRef = useRef(null);
  const postingRef = useRef(false);

  audioFileIdRef.current = audioFileId;
  accessTokenRef.current = accessToken;

  function isActive(runId, audioId) {
    return mountedRef.current
      && runIdRef.current === runId
      && audioFileIdRef.current === audioId;
  }

  function cancelCurrent() {
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (waitResolveRef.current) {
      const resolve = waitResolveRef.current;
      waitResolveRef.current = null;
      resolve();
    }
  }

  function wait(ms) {
    return new Promise((resolve) => {
      waitResolveRef.current = resolve;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        waitResolveRef.current = null;
        resolve();
      }, Math.max(0, ms));
    });
  }

  function storeReference(audioId, nextReference, nextStatus) {
    const stored = analysisRepository.save(audioId, {
      ...nextReference,
      status: nextStatus
    });
    const value = stored || {
      audioFileId: String(audioId),
      analysisId: String(nextReference.analysisId),
      jobId: nextReference.jobId ? String(nextReference.jobId) : "",
      status: nextStatus,
      updatedAt: ""
    };
    setReference(value);
    return value;
  }

  function finishWithError(runId, audioId, nextStatus, message, nextReference, { clearReference = false } = {}) {
    if (!isActive(runId, audioId)) return;
    if (clearReference) {
      analysisRepository.clear(audioId);
      setReference(null);
    } else if (nextReference?.analysisId) {
      storeReference(audioId, nextReference, nextStatus);
    }
    setStatus(nextStatus);
    setError(message);
  }

  function finishWithAnalysis(runId, audioId, mapped, nextReference) {
    if (!isActive(runId, audioId)) return;

    if (mapped.rawNotesCount > 0 && mapped.notes.length === 0) {
      setAnalysis(mapped);
      setNotesStatus("ready");
      storeReference(audioId, nextReference, ANALYSIS_STATUS.INVALID);
      setStatus(ANALYSIS_STATUS.INVALID);
      setError(
        `El backend devolvió ${mapped.rawNotesCount} nota(s), pero ninguna tiene tiempos y altura válidos. ` +
        "No se muestran datos parciales como si fueran resultados definitivos."
      );
      return;
    }

    setAnalysis(mapped);
    setNotesStatus("ready");
    const nextStatus = mapped.notes.length ? ANALYSIS_STATUS.COMPLETED : ANALYSIS_STATUS.EMPTY;
    storeReference(audioId, nextReference, nextStatus);
    setStatus(nextStatus);
    setError("");
  }

  async function runAnalysis(runId, audioId, startNew) {
    if (!isActive(runId, audioId)) return;

    cancelCurrent();
    const controller = new AbortController();
    controllerRef.current = controller;
    const getToken = () => accessTokenRef.current;
    let nextReference = analysisRepository.get(audioId);

    if (!startNew && !nextReference?.analysisId && getToken()) {
      // Otro navegador o almacenamiento borrado: se busca el último análisis en /users/me/progress.
      try {
        const remote = await findLatestAnalysisForAudio(audioId, getToken(), { signal: controller.signal });
        if (!isActive(runId, audioId)) return;
        if (remote?.analysisId) nextReference = storeReference(audioId, remote, ANALYSIS_STATUS.LOADING);
      } catch {
        if (!isActive(runId, audioId)) return;
      }
    }

    if (!startNew && !nextReference?.analysisId) {
      setStatus(ANALYSIS_STATUS.IDLE);
      return;
    }

    if (startNew) {
      if (!getToken()) {
        finishWithError(runId, audioId, ANALYSIS_STATUS.ERROR, "La sesión expiró. Inicia sesión nuevamente para analizar el audio.");
        return;
      }
      if (postingRef.current) return;

      postingRef.current = true;
      setStatus(ANALYSIS_STATUS.STARTING);
      setError("");
      setNotesStatus("idle");
      try {
        const startResult = await startOrRecoverAnalysis({
          audioFileId: audioId,
          accessToken: getToken(),
          localReference: analysisRepository.get(audioId),
          startRequest: (id, token) => startAudioAnalysis(id, token, { signal: controller.signal }),
          findRemote: (id, token) => findLatestAnalysisForAudio(id, token, { signal: controller.signal })
        });
        if (!isActive(runId, audioId)) return;
        if (startResult.kind === "conflict") {
          setStatus(ANALYSIS_STATUS.CONFLICT);
          setError(ANALYSIS_CONFLICT_MESSAGE);
          return;
        }

        nextReference = storeReference(
          audioId,
          startResult.reference,
          startResult.reference.status || ANALYSIS_STATUS.PENDING
        );
      } catch (requestError) {
        if (!isActive(runId, audioId)) return;
        if (requestError?.name === "AbortError") return;

        const requestStatus = requestError?.name === "RequestTimeoutError"
          ? ANALYSIS_STATUS.TIMEOUT
          : requestError?.name === "AnalysisDataError"
            ? ANALYSIS_STATUS.INVALID
            : ANALYSIS_STATUS.ERROR;
        finishWithError(
          runId,
          audioId,
          requestStatus,
          describeRequestError(requestError, "No fue posible iniciar el análisis."),
          nextReference
        );
        return;
      } finally {
        postingRef.current = false;
      }
    } else {
      setStatus(ANALYSIS_STATUS.LOADING);
    }

    if (!isActive(runId, audioId)) return;
    if (!nextReference?.analysisId) {
      setStatus(ANALYSIS_STATUS.IDLE);
      return;
    }

    storeReference(audioId, nextReference, nextReference.status || ANALYSIS_STATUS.LOADING);
    try {
      const result = await pollAnalysis({
        reference: nextReference,
        accessToken: getToken(),
        signal: controller.signal,
        getJob: getAnalysisJob,
        getResult: getAnalysis,
        getNotes: listAnalysisNotes,
        wait,
        onNotesStatus(nextNotesStatus) {
          setNotesStatus(nextNotesStatus);
          if (nextNotesStatus === "loading") setStatus(ANALYSIS_STATUS.LOADING);
        },
        onStatus(nextStatus) {
          if (!isActive(runId, audioId)) return;
          setStatus(nextStatus);
          setError("");
          storeReference(audioId, nextReference, nextStatus);
        },
        onAttempt: setPollCount
      });
      if (!isActive(runId, audioId)) return;

      if (result.status === ANALYSIS_STATUS.FAILED) {
        finishWithError(
          runId,
          audioId,
          ANALYSIS_STATUS.FAILED,
          result.errorMessage,
          nextReference
        );
        return;
      }

      finishWithAnalysis(runId, audioId, result.analysis, nextReference);
    } catch (requestError) {
      if (!isActive(runId, audioId) || requestError?.name === "AbortError") return;

      const statusCode = requestError?.status;
      if (findCausedByName(requestError, "AnalysisNotesFetchError")) setNotesStatus("error");
      if (findCausedByName(requestError, "AnalysisNotesDataError")) setNotesStatus("invalid");
      const nextStatus = requestError?.name === "RequestTimeoutError"
        || requestError?.name === "AnalysisPollingTimeoutError"
          ? ANALYSIS_STATUS.TIMEOUT
          : requestError instanceof AnalysisDataError
            ? ANALYSIS_STATUS.INVALID
            : ANALYSIS_STATUS.ERROR;

      finishWithError(
        runId,
        audioId,
        nextStatus,
        describeRequestError(requestError, "No fue posible consultar el análisis."),
        nextReference,
        {
          clearReference:
            statusCode === 404 && !findCausedByName(requestError, "AnalysisNotesFetchError")
        }
      );
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelCurrent();
    };
  }, []);

  useEffect(() => {
    const audioId = audioFileId;
    runIdRef.current += 1;
    const runId = runIdRef.current;

    cancelCurrent();
    setAnalysis(null);
    setError("");
    setPollCount(0);
    setNotesStatus("idle");

    const storedReference = analysisRepository.get(audioId);
    setReference(storedReference);

    if (!audioId) {
      setStatus(ANALYSIS_STATUS.NO_AUDIO);
      return undefined;
    }
    if (storedReference?.status === ANALYSIS_STATUS.CANCELLED) {
      setStatus(ANALYSIS_STATUS.CANCELLED);
      return undefined;
    }
    if (!storedReference?.analysisId) {
      // Sin referencia local: queda en IDLE mientras se busca un análisis previo en
      // /users/me/progress (si aparece, runAnalysis lo carga).
      setStatus(ANALYSIS_STATUS.IDLE);
      if (accessTokenRef.current) runAnalysis(runId, audioId, false);
      return () => {
        if (runIdRef.current === runId) cancelCurrent();
      };
    }

    setStatus(ANALYSIS_STATUS.LOADING);
    runAnalysis(runId, audioId, false);

    return () => {
      if (runIdRef.current === runId) cancelCurrent();
    };
  }, [audioFileId]);

  const start = useCallback(async () => {
    if (!audioFileId || postingRef.current) return;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    cancelCurrent();
    await runAnalysis(runId, audioFileId, true);
  }, [audioFileId]);

  const retry = useCallback(async () => {
    if (!audioFileId || postingRef.current) return;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    cancelCurrent();
    const storedReference = analysisRepository.get(audioFileId);
    await runAnalysis(runId, audioFileId, !storedReference?.analysisId);
  }, [audioFileId]);

  const cancel = useCallback(() => {
    if (!isAnalysisBusy(status)) return;
    runIdRef.current += 1;
    cancelCurrent();
    const storedReference = analysisRepository.get(audioFileId);
    if (storedReference?.analysisId) {
      storeReference(audioFileId, storedReference, ANALYSIS_STATUS.CANCELLED);
    }
    setStatus(ANALYSIS_STATUS.CANCELLED);
    setError("");
    setPollCount(0);
  }, [audioFileId, status]);

  return {
    status,
    statusLabel: getAnalysisStatusLabel(status),
    error,
    analysis,
    reference,
    pollCount,
    notesStatus,
    isBusy: isAnalysisBusy(status),
    hasReference: Boolean(reference?.analysisId),
    analysisId: reference?.analysisId || "",
    jobId: reference?.jobId || "",
    start,
    retry,
    cancel
  };
}
