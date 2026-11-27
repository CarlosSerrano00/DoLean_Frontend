import assert from "node:assert/strict";
import test from "node:test";
import {
  ANALYSIS_STATUS,
  isAnalysisBusy,
  isAnalysisError
} from "../../../entities/analysis/model/analysisStatus.js";
import { RequestTimeoutError } from "../../../shared/api/httpClient.js";
import {
  AnalysisPollingTimeoutError,
  AnalysisRetryError,
  pollAnalysis,
  startOrRecoverAnalysis
} from "./useAnalysis.js";

function analysisResponse(status, overrides = {}) {
  return {
    id: "analysis-1",
    audio_file_id: "audio-1",
    status,
    duration_seconds: 2,
    notes: [],
    ...overrides
  };
}

test("polling follows pending, processing, and completed job states", async () => {
  const statuses = [];
  const jobStatuses = ["pending", "processing", "completed"];
  let resultCalls = 0;

  const result = await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "job-1" },
    accessToken: "token",
    getJob: async () => ({ status: jobStatuses.shift() }),
    getResult: async () => {
      resultCalls += 1;
      return analysisResponse("completed");
    },
    onStatus: (status) => statuses.push(status),
    wait: async () => {}
  });

  assert.equal(result.status, ANALYSIS_STATUS.COMPLETED);
  assert.deepEqual(statuses, [ANALYSIS_STATUS.PENDING, ANALYSIS_STATUS.PROCESSING]);
  assert.equal(resultCalls, 1);
});

test("polling follows pending, processing, and completed analysis states", async () => {
  const statuses = [];
  const analysisStatuses = ["pending", "processing", "completed"];
  let calls = 0;

  const result = await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "" },
    accessToken: "token",
    getResult: async () => analysisResponse(analysisStatuses[calls++]),
    onStatus: (status) => statuses.push(status),
    wait: async () => {}
  });

  assert.equal(result.status, ANALYSIS_STATUS.COMPLETED);
  assert.deepEqual(statuses, [ANALYSIS_STATUS.PENDING, ANALYSIS_STATUS.PROCESSING]);
  assert.equal(calls, 3);
});

test("failed job is terminal and does not request analysis results", async () => {
  let resultCalls = 0;
  const result = await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "job-1" },
    accessToken: "token",
    getJob: async () => ({ status: "failed", error_message: "Falló el procesamiento." }),
    getResult: async () => {
      resultCalls += 1;
      return analysisResponse("completed");
    }
  });

  assert.equal(result.status, ANALYSIS_STATUS.FAILED);
  assert.equal(result.errorMessage, "Falló el procesamiento.");
  assert.equal(resultCalls, 0);
});

test("failed analysis result is terminal", async () => {
  let resultCalls = 0;
  const result = await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "" },
    accessToken: "token",
    getResult: async () => {
      resultCalls += 1;
      return analysisResponse("failed", { error_message: "Audio inválido." });
    }
  });

  assert.equal(result.status, ANALYSIS_STATUS.FAILED);
  assert.equal(result.errorMessage, "Audio inválido.");
  assert.equal(resultCalls, 1);
});

test("completed analysis fetches notes only when the analysis response omits them", async () => {
  const rawAnalysis = analysisResponse("completed");
  delete rawAnalysis.notes;
  const controller = new AbortController();
  let notesCalls = 0;
  const notesStatuses = [];

  const result = await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "" },
    accessToken: "token",
    signal: controller.signal,
    getResult: async () => rawAnalysis,
    getNotes: async (analysisId, _token, options) => {
      notesCalls += 1;
      assert.equal(analysisId, "analysis-1");
      assert.ok(options.signal);
      return { items: [{
        segment_index: 0,
        start_time: 0.1,
        end_time: 0.8,
        detected_midi: 69,
        note_name: "A4",
        frequency_hz: 440,
        deviation_cents: 0,
        confidence: 0.95
      }] };
    },
    onNotesStatus: (status) => notesStatuses.push(status)
  });

  assert.equal(notesCalls, 1);
  assert.deepEqual(notesStatuses, ["loading", "ready"]);
  assert.equal(result.analysis.notesState, "loaded");
  assert.equal(result.analysis.notes.length, 1);
});

test("completed analysis with an explicit empty notes array does not fetch notes again", async () => {
  let notesCalls = 0;
  const result = await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "" },
    accessToken: "token",
    getResult: async () => analysisResponse("completed", { notes: [] }),
    getNotes: async () => {
      notesCalls += 1;
      return { items: [] };
    }
  });

  assert.equal(result.analysis.notesState, "loaded");
  assert.deepEqual(result.analysis.notes, []);
  assert.equal(notesCalls, 0);
});

test("failure to fetch missing notes is reported distinctly and not mistaken for an empty result", async () => {
  const rawAnalysis = analysisResponse("completed");
  delete rawAnalysis.notes;
  const notesStatuses = [];

  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "" },
      accessToken: "token",
      getResult: async () => rawAnalysis,
      getNotes: async () => {
        throw Object.assign(new Error("HTTP 503"), { status: 503 });
      },
      onNotesStatus: (status) => notesStatuses.push(status),
      wait: async () => {},
      maxTransientErrors: 1
    }),
    (error) => error instanceof AnalysisRetryError && error.cause.name === "AnalysisNotesFetchError"
  );
  assert.deepEqual(notesStatuses, ["loading"]);
});

test("invalid notes response structure is rejected instead of mapped to no notes", async () => {
  const rawAnalysis = analysisResponse("completed");
  delete rawAnalysis.notes;

  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "" },
      accessToken: "token",
      getResult: async () => rawAnalysis,
      getNotes: async () => ({ unexpected: [] })
    }),
    (error) => error.name === "AnalysisNotesDataError"
  );
});

test("transient server errors stop after the configured retry limit", async () => {
  const serverError = Object.assign(new Error("HTTP 500"), { status: 500 });
  let calls = 0;

  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "" },
      accessToken: "token",
      getResult: async () => {
        calls += 1;
        throw serverError;
      },
      wait: async () => {},
      maxTransientErrors: 3
    }),
    (error) => error instanceof AnalysisRetryError && error.status === 500
  );
  assert.equal(calls, 3);
});

test("analysis polling never runs duplicate requests concurrently", async () => {
  const statuses = ["pending", "processing", "completed"];
  let activeRequests = 0;
  let maxActiveRequests = 0;

  await pollAnalysis({
    reference: { analysisId: "analysis-1", jobId: "" },
    accessToken: "token",
    getResult: async () => {
      activeRequests += 1;
      maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
      await Promise.resolve();
      activeRequests -= 1;
      return analysisResponse(statuses.shift());
    },
    wait: async () => {}
  });

  assert.equal(maxActiveRequests, 1);
});

test("HTTP 422 is definitive and is not retried", async () => {
  const validationError = Object.assign(new Error("HTTP 422"), { status: 422 });
  let calls = 0;

  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "" },
      accessToken: "token",
      getResult: async () => {
        calls += 1;
        throw validationError;
      },
      wait: async () => {}
    }),
    (error) => error === validationError
  );
  assert.equal(calls, 1);
});

test("timed-out requests are retried only a limited number of times", async () => {
  let calls = 0;
  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "" },
      accessToken: "token",
      getResult: async () => {
        calls += 1;
        throw new RequestTimeoutError(10);
      },
      wait: async () => {},
      maxTransientErrors: 2
    }),
    (error) => error.name === "RequestTimeoutError"
  );
  assert.equal(calls, 2);
});

test("polling ends with a timeout when its overall deadline expires", async () => {
  let now = 0;
  let jobCalls = 0;

  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "job-1" },
      accessToken: "token",
      getJob: async () => {
        jobCalls += 1;
        return { status: "pending" };
      },
      wait: async (ms) => { now += ms; },
      now: () => now,
      maxDurationMs: 100
    }),
    AnalysisPollingTimeoutError
  );
  assert.equal(jobCalls, 1);
});

test("polling cancellation does not trigger retries", async () => {
  const controller = new AbortController();
  let calls = 0;

  await assert.rejects(
    pollAnalysis({
      reference: { analysisId: "analysis-1", jobId: "job-1" },
      accessToken: "token",
      signal: controller.signal,
      getJob: async () => {
        calls += 1;
        controller.abort();
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      }
    }),
    (error) => error.name === "AbortError"
  );
  assert.equal(calls, 1);
});

test("HTTP 409 resumes a valid local reference or reports a conflict without IDs", async () => {
  const conflict = Object.assign(new Error("Conflict"), { status: 409 });
  const localReference = { audioFileId: "audio-1", analysisId: "analysis-local", jobId: "job-local" };

  const recovered = await startOrRecoverAnalysis({
    audioFileId: "audio-1",
    accessToken: "token",
    localReference,
    startRequest: async () => { throw conflict; }
  });
  const unresolved = await startOrRecoverAnalysis({
    audioFileId: "audio-2",
    accessToken: "token",
    localReference: null,
    startRequest: async () => { throw conflict; }
  });

  assert.deepEqual(recovered, { kind: "recovered", reference: localReference });
  assert.deepEqual(unresolved, { kind: "conflict" });
});

test("a transient POST creation error is not automatically retried", async () => {
  const errors = [
    Object.assign(new Error("HTTP 500"), { status: 500 }),
    new RequestTimeoutError(30_000)
  ];

  for (const expectedError of errors) {
    let calls = 0;
    await assert.rejects(
      startOrRecoverAnalysis({
        audioFileId: "audio-1",
        accessToken: "token",
        localReference: null,
        startRequest: async () => {
          calls += 1;
          throw expectedError;
        }
      }),
      (error) => error === expectedError
    );
    assert.equal(calls, 1);
  }
});

test("cancelled is neither a busy state nor a server error", () => {
  assert.equal(isAnalysisBusy(ANALYSIS_STATUS.CANCELLED), false);
  assert.equal(isAnalysisError(ANALYSIS_STATUS.CANCELLED), false);
});
