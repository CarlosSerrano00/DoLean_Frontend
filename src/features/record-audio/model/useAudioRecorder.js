import { useCallback, useEffect, useRef, useState } from "react";
import { createVoiceRecordingSession } from "../../../shared/lib/audio/recorder";
import { convertRecordingToWav } from "../../../shared/lib/audio/audioFiles";

export function useAudioRecorder() {
  const [status, setStatus] = useState("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const sessionRef = useRef(null);
  const generationRef = useRef(0);
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (status === "requesting" || status === "recording") return;
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    setStatus("requesting");
    setError("");
    setFile(null);
    setSeconds(0);

    try {
      const session = await createVoiceRecordingSession();
      if (generationRef.current !== generation) {
        session.cancel();
        return;
      }
      sessionRef.current = session;
      session.start();
      startedAtRef.current = Date.now();
      setStatus("recording");
      clearTimer();
      timerRef.current = window.setInterval(() => {
        setSeconds((Date.now() - startedAtRef.current) / 1000);
      }, 200);
    } catch (recordingError) {
      if (generationRef.current !== generation) return;
      sessionRef.current?.cancel();
      sessionRef.current = null;
      setError(recordingError.message);
      setStatus("error");
    }
  }, [clearTimer, status]);

  const stop = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return null;
    clearTimer();
    setStatus("processing");
    try {
      const capturedFile = await session.stop();
      sessionRef.current = null;
      setSeconds((Date.now() - startedAtRef.current) / 1000);
      if (!capturedFile) {
        setError("No se capturó audio. Intenta grabar de nuevo.");
        setStatus("error");
        return null;
      }
      const recordedFile = await convertRecordingToWav(capturedFile);
      setFile(recordedFile);
      setStatus("ready");
      return recordedFile;
    } catch (recordingError) {
      setError(recordingError.message || "No fue posible finalizar la grabación.");
      setStatus("error");
      return null;
    }
  }, [clearTimer]);

  const cancel = useCallback(() => {
    generationRef.current += 1;
    clearTimer();
    sessionRef.current?.cancel();
    sessionRef.current = null;
    setStatus("idle");
    setSeconds(0);
    setError("");
    setFile(null);
  }, [clearTimer]);

  const reset = useCallback(() => {
    generationRef.current += 1;
    clearTimer();
    sessionRef.current?.cancel();
    sessionRef.current = null;
    setStatus("idle");
    setSeconds(0);
    setError("");
    setFile(null);
  }, [clearTimer]);

  useEffect(() => () => {
    generationRef.current += 1;
    clearTimer();
    sessionRef.current?.cancel();
  }, [clearTimer]);

  return {
    status,
    seconds,
    error,
    file,
    isRecording: status === "recording",
    isRequesting: status === "requesting",
    isProcessing: status === "processing",
    start,
    stop,
    cancel,
    reset
  };
}
