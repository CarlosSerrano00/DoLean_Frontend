import { useCallback, useEffect, useRef, useState } from "react";
import { analysisRepository } from "../../../entities/analysis";
import { useAnalysis } from "../../../features/analyze-audio";
import { downloadProjectAudio, listProjectAudio } from "../../../features/import-audio";
import { decodeAudioFile } from "../../../shared/lib/audio/audioFiles";
import { audioLibrary } from "../../../shared/lib/audio/audioLibrary";

export function useAnalysisPageData({ projectId, accessToken, preferredAudioId = "", enabled = true }) {
  const [audioFiles, setAudioFiles] = useState([]);
  const [listStatus, setListStatus] = useState("loading");
  const [listError, setListError] = useState("");
  const [selectedAudioId, setSelectedAudioId] = useState("");
  const [audioAsset, setAudioAsset] = useState(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState("");

  const listRequestRef = useRef(0);
  const audioRequestRef = useRef(0);
  const listControllerRef = useRef(null);
  const audioControllerRef = useRef(null);

  const loadAudioFiles = useCallback(async () => {
    listControllerRef.current?.abort();
    if (!enabled || !projectId || !accessToken) {
      listControllerRef.current = null;
      setListStatus("idle");
      return;
    }

    const requestId = listRequestRef.current + 1;
    listRequestRef.current = requestId;
    const controller = new AbortController();
    listControllerRef.current = controller;
    setListStatus("loading");
    setListError("");

    try {
      const response = await listProjectAudio(projectId, accessToken, { signal: controller.signal });
      if (listRequestRef.current !== requestId) return;
      const items = Array.isArray(response?.items) ? response.items : [];
      setAudioFiles(items);
      setListStatus("ready");
    } catch (requestError) {
      if (listRequestRef.current !== requestId || requestError?.name === "AbortError") return;
      setAudioFiles([]);
      setListStatus("error");
      setListError(
        requestError?.status === 404
          ? "El proyecto no existe o no tienes acceso a él."
          : requestError?.message || "No fue posible consultar los audios del proyecto."
      );
    } finally {
      if (listControllerRef.current === controller) listControllerRef.current = null;
    }
  }, [projectId, accessToken, enabled]);

  useEffect(() => {
    listRequestRef.current += 1;
    audioRequestRef.current += 1;
    listControllerRef.current?.abort();
    audioControllerRef.current?.abort();
    setAudioFiles([]);
    setListError("");
    setSelectedAudioId("");
    setAudioAsset(null);
    setAudioLoading(false);
    setAudioError("");

    if (!enabled || !projectId || !accessToken) {
      setListStatus("idle");
      return undefined;
    }

    loadAudioFiles();
    return () => {
      listRequestRef.current += 1;
      audioRequestRef.current += 1;
      listControllerRef.current?.abort();
      audioControllerRef.current?.abort();
    };
  }, [projectId, accessToken, enabled, loadAudioFiles]);

  useEffect(() => {
    if (!audioFiles.length) {
      setSelectedAudioId("");
      return;
    }

    setSelectedAudioId((current) => {
      if (current && audioFiles.some((file) => file.id === current)) return current;

      if (preferredAudioId && audioFiles.some((file) => file.id === preferredAudioId)) {
        return preferredAudioId;
      }

      const cached = audioLibrary.get(projectId);
      if (cached?.remoteId && audioFiles.some((file) => file.id === cached.remoteId)) {
        return cached.remoteId;
      }

      const withSavedAnalysis = audioFiles.find((file) => analysisRepository.get(file.id)?.analysisId);
      return (withSavedAnalysis || audioFiles[0])?.id || "";
    });
  }, [audioFiles, preferredAudioId, projectId]);

  useEffect(() => {
    if (!selectedAudioId) {
      setAudioAsset(null);
      setAudioLoading(false);
      setAudioError("");
      return undefined;
    }

    const selectedFile = audioFiles.find((file) => file.id === selectedAudioId);
    if (!selectedFile) return undefined;

    if (!accessToken) {
      setAudioAsset(null);
      setAudioLoading(false);
      setAudioError("La sesión expiró. Inicia sesión nuevamente para descargar el audio.");
      return undefined;
    }

    const cached = audioLibrary.get(projectId);
    if (cached?.remoteId === selectedAudioId) {
      setAudioAsset(cached);
      setAudioLoading(false);
      setAudioError("");
      return undefined;
    }

    let active = true;
    const requestId = audioRequestRef.current + 1;
    audioRequestRef.current = requestId;
    const controller = new AbortController();
    audioControllerRef.current = controller;
    setAudioAsset(null);
    setAudioLoading(true);
    setAudioError("");

    (async () => {
      let decoded = null;
      try {
        const file = await downloadProjectAudio(selectedFile, accessToken, { signal: controller.signal });
        decoded = await decodeAudioFile(file);
        if (!active || audioRequestRef.current !== requestId) {
          if (decoded?.url) URL.revokeObjectURL(decoded.url);
          return;
        }

        const asset = { ...decoded, remoteId: selectedFile.id };
        audioLibrary.register(projectId, asset);
        setAudioAsset(asset);
      } catch (requestError) {
        if (
          active
          && audioRequestRef.current === requestId
          && requestError?.name !== "AbortError"
        ) {
          setAudioError(
            requestError?.message || "No fue posible cargar la forma de onda de este audio."
          );
        }
      } finally {
        if (active && audioRequestRef.current === requestId) setAudioLoading(false);
        if (audioControllerRef.current === controller) audioControllerRef.current = null;
      }
    })();

    return () => {
      active = false;
      audioRequestRef.current += 1;
      controller.abort();
    };
  }, [selectedAudioId, projectId, accessToken, audioFiles]);

  const analysis = useAnalysis({
    audioFileId: enabled ? (selectedAudioId || null) : null,
    accessToken
  });

  return {
    audioFiles,
    listStatus,
    listError,
    selectedAudioId,
    selectedAudio: audioFiles.find((file) => file.id === selectedAudioId) || null,
    selectAudio: setSelectedAudioId,
    audioAsset,
    audioLoading,
    audioError,
    reloadAudioFiles: loadAudioFiles,
    analysis
  };
}
