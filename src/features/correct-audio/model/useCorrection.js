import { useCallback, useEffect, useRef, useState } from "react";
import { getAnalysisJob } from "../../../entities/analysis/api/analysisApi.js";
import { decodeAudioFile } from "../../../shared/lib/audio/audioFiles.js";
import {
  downloadCorrectedVersion,
  getCorrectedVersion,
  listCorrectedVersions,
  requestCorrection,
  shouldWakeWorker,
  wakeWorker
} from "../api/correctionApi.js";
import { rememberCorrection } from "./correctionStore.js";

export const CORRECTION_STATUS = {
  IDLE: "idle",
  REQUESTING: "requesting",
  PROCESSING: "processing",
  LOADING: "loading",
  READY: "ready",
  ERROR: "error"
};

// Empieza rápido (tomas cortas terminan en segundos) y luego espacia las consultas.
const POLL_DELAYS_MS = [1000, 1500, 2000, 3000];
const MAX_WAIT_MS = 10 * 60 * 1000; // el plan gratuito procesa lento

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => {
    clearTimeout(timer);
    const error = new Error("Cancelado");
    error.name = "AbortError";
    reject(error);
  }, { once: true });
});

/**
 * Corrección de afinación de un audio: solicita, hace polling de /jobs/{id},
 * lista /versions y descarga la versión corregida para la comparación A/B.
 */
export function useCorrection({ audioFileId, accessToken }) {
  const [status, setStatus] = useState(CORRECTION_STATUS.IDLE);
  const [error, setError] = useState("");
  const [versions, setVersions] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [correctedAsset, setCorrectedAsset] = useState(null);
  const [pollCount, setPollCount] = useState(0);
  const [notice, setNotice] = useState("");
  const [startedAt, setStartedAt] = useState(null);
  const controllerRef = useRef(null);
  const assetRef = useRef(null);

  const replaceAsset = useCallback((next) => {
    if (assetRef.current?.url && assetRef.current.url !== next?.url) URL.revokeObjectURL(assetRef.current.url);
    assetRef.current = next;
    setCorrectedAsset(next);
  }, []);

  const abort = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const refreshVersions = useCallback(async (signal) => {
    if (!audioFileId || !accessToken) return [];
    const list = await listCorrectedVersions(audioFileId, accessToken, { signal });
    const items = Array.isArray(list) ? list : [];
    setVersions(items);
    return items;
  }, [audioFileId, accessToken]);

  const loadVersion = useCallback(async (versionOrId) => {
    if (!accessToken || !versionOrId) return null;
    abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus(CORRECTION_STATUS.LOADING);
    setError("");
    try {
      const id = typeof versionOrId === "string" ? versionOrId : versionOrId.id;
      const version = await getCorrectedVersion(id, accessToken, { signal: controller.signal });
      const file = await downloadCorrectedVersion(version, accessToken, { signal: controller.signal });
      const decoded = await decodeAudioFile(file);
      if (controller.signal.aborted) {
        URL.revokeObjectURL(decoded.url);
        return null;
      }
      const asset = { ...decoded, file, versionId: version.id };
      setActiveVersion(version);
      replaceAsset(asset);
      setStatus(CORRECTION_STATUS.READY);
      return asset;
    } catch (loadError) {
      if (loadError?.name === "AbortError") return null;
      setError(loadError.message || "No se pudo cargar la versión corregida.");
      setStatus(CORRECTION_STATUS.ERROR);
      return null;
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, [accessToken, abort, replaceAsset]);

  /**
   * `payload` = cuerpo completo de POST /corrections (buildCorrectionPayload).
   * Devuelve el asset de la versión, o `{ nothingToCorrect: true }` si ya está afinado.
   */
  const apply = useCallback(async (payload, { label = "" } = {}) => {
    if (!audioFileId || !accessToken) return null;
    abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    setError("");
    setPollCount(0);
    setStatus(CORRECTION_STATUS.REQUESTING);
    setNotice("");
    try {
      let started;
      try {
        started = await requestCorrection(audioFileId, payload, accessToken);
      } catch (requestError) {
        // El motor elegido no está instalado en el servidor: se reintenta con el predeterminado.
        if (requestError?.code === "engine_unavailable" && payload?.engine) {
          const { engine, ...withoutEngine } = payload;
          started = await requestCorrection(audioFileId, withoutEngine, accessToken);
          setNotice(`El motor ${engine} no está disponible en el servidor; se usó el predeterminado.`);
        } else {
          throw requestError;
        }
      }
      setStartedAt(Date.now());
      if (label) rememberCorrection(started.correction_request_id, label);
      setStatus(CORRECTION_STATUS.PROCESSING);
      const deadline = Date.now() + MAX_WAIT_MS;
      const wakeUrl = started.worker_wake_url;
      let lastWakeAt = null;
      if (shouldWakeWorker(wakeUrl, started.status, lastWakeAt)) {
        wakeWorker(wakeUrl);
        lastWakeAt = Date.now();
      }
      let polls = 0;
      for (;;) {
        await sleep(POLL_DELAYS_MS[Math.min(polls, POLL_DELAYS_MS.length - 1)], signal);
        const job = await getAnalysisJob(started.job_id, accessToken, { signal });
        polls += 1;
        setPollCount(polls);
        if (job.status === "completed") break;
        if (shouldWakeWorker(wakeUrl, job.status, lastWakeAt)) {
          wakeWorker(wakeUrl);
          lastWakeAt = Date.now();
        }
        if (job.status === "failed" || job.status === "cancelled") {
          throw new Error(job.error_message || "El backend no pudo corregir el audio.");
        }
        if (Date.now() > deadline) {
          throw new Error("La corrección sigue en proceso. Vuelve a abrir el editor en unos minutos.");
        }
      }
      const items = await refreshVersions(signal);
      const latest = items.find((item) => item.correction_request_id === started.correction_request_id) || items[0];
      if (!latest) throw new Error("La corrección terminó pero no se encontró la versión generada.");
      if (controllerRef.current === controller) controllerRef.current = null;
      const asset = await loadVersion(latest);
      return asset ? { ...asset, correctionRequestId: started.correction_request_id } : null;
    } catch (applyError) {
      if (applyError?.name === "AbortError") return null;
      if (applyError?.code === "nothing_to_correct") {
        setNotice(applyError.message || "Ya está afinado con esa escala: no hay nada que corregir.");
        setStatus(assetRef.current ? CORRECTION_STATUS.READY : CORRECTION_STATUS.IDLE);
        return { nothingToCorrect: true, message: applyError.message };
      }
      setError(applyError.message || "No se pudo corregir el audio.");
      setStatus(CORRECTION_STATUS.ERROR);
      return null;
    } finally {
      setStartedAt(null);
    }
  }, [audioFileId, accessToken, abort, refreshVersions, loadVersion]);

  useEffect(() => {
    abort();
    replaceAsset(null);
    setActiveVersion(null);
    setVersions([]);
    setError("");
    setNotice("");
    setStatus(CORRECTION_STATUS.IDLE);
    if (!audioFileId || !accessToken) return undefined;
    const controller = new AbortController();
    refreshVersions(controller.signal).catch(() => {});
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioFileId, accessToken]);

  useEffect(() => () => {
    controllerRef.current?.abort();
    if (assetRef.current?.url) URL.revokeObjectURL(assetRef.current.url);
  }, []);

  return {
    status,
    error,
    notice,
    startedAt,
    versions,
    activeVersion,
    correctedAsset,
    pollCount,
    isBusy: [CORRECTION_STATUS.REQUESTING, CORRECTION_STATUS.PROCESSING, CORRECTION_STATUS.LOADING].includes(status),
    apply,
    loadVersion,
    refreshVersions,
    cancel: () => {
      abort();
      setStatus(assetRef.current ? CORRECTION_STATUS.READY : CORRECTION_STATUS.IDLE);
    }
  };
}
