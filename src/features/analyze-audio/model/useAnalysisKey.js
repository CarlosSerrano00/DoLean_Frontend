import { useEffect, useState } from "react";
import { getAnalysisKey, mapKeyResponse } from "../../../entities/analysis/index.js";

/**
 * GET /analyses/{id}/key con la escala elegida. Devuelve la tonalidad detectada,
 * el histograma de clases de altura y la nota objetivo sugerida para cada nota.
 */
export function useAnalysisKey({ analysisId, accessToken, scale = "detected", tonic = "C", mode = "major", enabled = true }) {
  const [state, setState] = useState({ status: "idle", data: null, error: "" });

  useEffect(() => {
    if (!enabled || !analysisId || !accessToken) {
      setState({ status: "idle", data: null, error: "" });
      return undefined;
    }
    const controller = new AbortController();
    setState((current) => ({ ...current, status: "loading", error: "" }));
    getAnalysisKey(analysisId, accessToken, { scale, tonic, mode, signal: controller.signal, timeoutMs: 70_000 })
      .then((payload) => setState({ status: "ready", data: mapKeyResponse(payload), error: "" }))
      .catch((error) => {
        if (error?.name === "AbortError") return;
        setState({ status: "error", data: null, error: error.message || "No se pudo consultar la tonalidad." });
      });
    return () => controller.abort();
  }, [analysisId, accessToken, scale, tonic, mode, enabled]);

  return state;
}
