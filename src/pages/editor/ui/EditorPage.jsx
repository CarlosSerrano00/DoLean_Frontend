import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Activity, AlertTriangle, CheckCircle2, Music2, RefreshCw, Trash2, Wand2, X } from "lucide-react";
import { ANALYSIS_STATUS, analysisRepository, buildPitchSegments, isAnalysisError } from "../../../entities/analysis";
import { projectRepository, seedProjects, useProjects } from "../../../entities/project";
import { useSession } from "../../../entities/user";
import {
  TIMELINE_SECONDS,
  adjustNoteDrift,
  correctNote,
  deleteNote,
  moveNote,
  noteRepository,
  pitchRows as defaultPitchRows,
  setNotePitch,
  splitNote,
  splitNoteAt
} from "../../../entities/note";
import { useAnalysis } from "../../../features/analyze-audio";
import {
  CORRECTION_STATUS,
  CorrectionDialog,
  buildCorrectionEdits,
  buildCorrectionPayload,
  correctionLabel,
  describeCorrection,
  describeQuality,
  listCorrectionEngines,
  loadCorrectionSettings,
  saveCorrectionSettings,
  useCorrection
} from "../../../features/correct-audio";
import {
  deleteAudioFile,
  downloadProjectAudio,
  getAudioFile,
  listProjectAudio,
  uploadProjectAudio,
  useAudioImport
} from "../../../features/import-audio";
import { usePlayback } from "../../../features/transport";
import { AUDIO_ACCEPT, slicePeaks } from "../../../shared/lib/audio/audioFiles";
import { audioLibrary } from "../../../shared/lib/audio/audioLibrary";
import { audioBufferToWav, downloadBlob } from "../../../shared/lib/audio/wav";
import { formatTime } from "../../../shared/lib/format";
import { useToast } from "../../../shared/lib/hooks/useToast";
import { resolveEditorNotes } from "../model/editorNotes.js";
import { Toast } from "../../../shared/ui";
import { StudioTopbar } from "../../../widgets/studio-topbar";
import { ToolRail } from "../../../widgets/tool-rail";
import { WaveformTimeline } from "../../../widgets/waveform-timeline";
import { PianoRoll } from "../../../widgets/piano-roll";
import { PitchTrajectory } from "../../../widgets/pitch-trajectory";
import { NoteInspector } from "../../../widgets/note-inspector";
import { TransportBar } from "../../../widgets/transport-bar";

const TOOL_HINTS = {
  select: "Selecciona una nota para inspeccionarla",
  move: "Arrastra para mover · ↑ ↓ cambia de nota",
  split: "Haz clic sobre una nota para dividirla",
  resize: "Arrastra una nota para ajustar su duración"
};

function loadProjectNotes(projectId) {
  return noteRepository.get(projectId);
}

export function EditorPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects, setProjects } = useProjects();
  const { session } = useSession();
  const project =
    projects.find((item) => item.id === projectId) ||
    seedProjects.find((item) => item.id === projectId) ||
    { ...seedProjects[0], id: projectId };
  const isDemoProject = seedProjects.some((item) => item.id === projectId);

  const [notes, setNotes] = useState(() => resolveEditorNotes({
    isDemoProject,
    demoNotes: loadProjectNotes(projectId)
  }));
  const [selectedId, setSelectedId] = useState(() => {
    if (!isDemoProject) return null;
    const loaded = loadProjectNotes(projectId);
    return loaded[3]?.id ?? loaded[0]?.id ?? null;
  });
  const [pitchRows, setPitchRows] = useState(defaultPitchRows);
  const [history, setHistory] = useState({ past: [], future: [] });
  const [saveState, setSaveState] = useState("saved");
  const [tool, setTool] = useState("select");
  const [zoom, setZoom] = useState(1);
  const [abMode, setAbMode] = useState("original");
  const [inspectorOpen, setInspectorOpen] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia("(min-width: 981px)").matches
  );
  const [audioAsset, setAudioAsset] = useState(() => audioLibrary.get(projectId));
  const [audioFiles, setAudioFiles] = useState([]);
  const [selectedAudioId, setSelectedAudioId] = useState("");
  const [remoteAudioLoading, setRemoteAudioLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showPitchTrack, setShowPitchTrack] = useState(false);
  const [correctionDialogOpen, setCorrectionDialogOpen] = useState(false);
  const [engines, setEngines] = useState(null);

  const audioImport = useAudioImport();
  const fileInputRef = useRef(null);
  const notesRef = useRef(notes);
  const historyRef = useRef(history);
  const editSnapshotRef = useRef(null);
  const analysisNotesKeyRef = useRef(null);
  const analysisSourceRef = useRef(null);
  const saveStateRef = useRef(saveState);
  const projectIdRef = useRef(projectId);
  const remoteAudioControllerRef = useRef(null);
  const analysis = useAnalysis({
    audioFileId: isDemoProject ? null : (selectedAudioId || null),
    accessToken: session?.accessToken
  });
  const correction = useCorrection({
    audioFileId: isDemoProject ? null : (selectedAudioId || null),
    accessToken: session?.accessToken
  });
  const showCorrected = abMode === "corregido" && Boolean(correction.correctedAsset);
  const pendingSeekRef = useRef(null);

  notesRef.current = notes;
  historyRef.current = history;
  saveStateRef.current = saveState;
  projectIdRef.current = projectId;

  const analysisDuration = analysis.analysis?.durationSeconds;
  const timelineDuration = useMemo(() => {
    if (isDemoProject) {
      return Math.max(16, Math.min(audioAsset?.duration || TIMELINE_SECONDS, TIMELINE_SECONDS));
    }
    return Math.max(1, audioAsset?.duration || analysisDuration || TIMELINE_SECONDS);
  }, [isDemoProject, audioAsset?.duration, analysisDuration]);

  const visiblePeaks = useMemo(() => {
    if (showCorrected && correction.correctedAsset?.peaks) return correction.correctedAsset.peaks;
    if (!audioAsset?.peaks) return null;
    if (!isDemoProject) return audioAsset.peaks;
    return slicePeaks(audioAsset.peaks, timelineDuration / audioAsset.duration);
  }, [audioAsset, isDemoProject, timelineDuration, showCorrected, correction.correctedAsset]);

  const playback = usePlayback({
    duration: timelineDuration,
    audioUrl: showCorrected ? correction.correctedAsset.url : audioAsset?.url
  });
  const selectedNote = notes.find((note) => note.id === selectedId) || null;
  const pitchSegments = useMemo(() => buildPitchSegments(notes), [notes]);
  const { toast, showToast, dismissToast } = useToast();

  useEffect(() => {
    if (isDemoProject || !session?.accessToken || projects.some((item) => item.id === projectId)) return undefined;
    let active = true;
    projectRepository.get(session.accessToken, projectId)
      .then((remote) => {
        if (active) setProjects((current) => current.some((item) => item.id === remote.id) ? current : [...current, remote]);
      })
      .catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, session?.accessToken, isDemoProject]);

  async function loadExistingAudio(audioFile) {
    if (!audioFile || remoteAudioLoading || uploading) return;
    remoteAudioControllerRef.current?.abort();
    const controller = new AbortController();
    remoteAudioControllerRef.current = controller;
    const requestedProjectId = projectId;
    setRemoteAudioLoading(true);
    try {
      const freshMetadata = await getAudioFile(audioFile.id, session.accessToken, {
        signal: controller.signal
      });
      const file = await downloadProjectAudio(freshMetadata, session.accessToken, {
        signal: controller.signal
      });
      const decoded = await audioImport.importFile(file);
      if (!decoded) return;
      if (controller.signal.aborted || projectIdRef.current !== requestedProjectId) {
        URL.revokeObjectURL(decoded.url);
        return;
      }
      const asset = { ...decoded, remoteId: audioFile.id };
      audioLibrary.register(projectId, asset);
      setAudioAsset(asset);
      setSelectedAudioId(audioFile.id);
      setProjects((current) =>
        current.map((item) =>
          item.id === projectId
            ? {
                ...item,
                files: audioFiles.length || item.files || 1,
                source: asset.name,
                duration: formatTime(asset.duration)
              }
            : item
        )
      );
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") return;
      showToast(error.message || "No fue posible recuperar el audio guardado.", {
        title: "Audio no disponible",
        tone: "error",
        duration: 5000
      });
    } finally {
      if (remoteAudioControllerRef.current === controller) {
        remoteAudioControllerRef.current = null;
        if (projectIdRef.current === requestedProjectId) setRemoteAudioLoading(false);
      }
    }
  }

  const markDirty = useCallback(() => {
    setSaveState("dirty");
  }, []);

  const applyChange = useCallback((updater) => {
    const current = notesRef.current;
    const next = typeof updater === "function" ? updater(current) : updater;
    if (!next || next === current) return false;

    const nextHistory = {
      past: [...historyRef.current.past.slice(-59), current],
      future: []
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    notesRef.current = next;
    setNotes(next);
    markDirty();
    return true;
  }, [markDirty]);

  const previewNote = useCallback((noteId, patch) => {
    setNotes((current) => {
      const next = moveNote(current, noteId, patch);
      notesRef.current = next;
      return next;
    });
    markDirty();
  }, [markDirty]);

  const beginEdit = useCallback(() => {
    if (!editSnapshotRef.current) editSnapshotRef.current = notesRef.current;
  }, []);

  const endEdit = useCallback(() => {
    const snapshot = editSnapshotRef.current;
    editSnapshotRef.current = null;
    if (!snapshot || snapshot === notesRef.current) return;
    const nextHistory = {
      past: [...historyRef.current.past.slice(-59), snapshot],
      future: []
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }, []);

  const commitNote = useCallback((noteId, patch) => {
    applyChange((current) => moveNote(current, noteId, patch));
  }, [applyChange]);

  const commitPitch = useCallback((noteId, pitch, row) => {
    applyChange((current) => setNotePitch(current, noteId, pitch, row));
  }, [applyChange]);

  const previewDrift = useCallback((noteId, reduction) => {
    setNotes((current) => {
      const next = adjustNoteDrift(current, noteId, reduction);
      notesRef.current = next;
      return next;
    });
    markDirty();
  }, [markDirty]);

  const commitDrift = useCallback((noteId, reduction) => {
    applyChange((current) => adjustNoteDrift(current, noteId, reduction));
  }, [applyChange]);

  const undo = useCallback(() => {
    const current = historyRef.current;
    if (!current.past.length) return;
    const previous = current.past[current.past.length - 1];
    const nextHistory = {
      past: current.past.slice(0, -1),
      future: [notesRef.current, ...current.future]
    };
    historyRef.current = nextHistory;
    notesRef.current = previous;
    setHistory(nextHistory);
    setNotes(previous);
    setSelectedId((id) => (previous.some((note) => note.id === id) ? id : previous[0]?.id ?? null));
    markDirty();
  }, [markDirty]);

  const redo = useCallback(() => {
    const current = historyRef.current;
    if (!current.future.length) return;
    const next = current.future[0];
    const nextHistory = {
      past: [...current.past, notesRef.current],
      future: current.future.slice(1)
    };
    historyRef.current = nextHistory;
    notesRef.current = next;
    setHistory(nextHistory);
    setNotes(next);
    setSelectedId((id) => (next.some((note) => note.id === id) ? id : next[0]?.id ?? null));
    markDirty();
  }, [markDirty]);

  const saveProject = useCallback(() => {
    setSaveState("saving");
    noteRepository.save(projectId, notesRef.current);
    noteRepository.saveSource(projectId, analysisSourceRef.current || "");
    window.setTimeout(() => {
      setSaveState("saved");
      showToast("Las notas y ajustes de esta sesión se guardaron en el navegador.", {
        title: "Proyecto guardado",
        tone: "success"
      });
    }, 260);
  }, [projectId, showToast]);

  const handleDelete = useCallback((noteId) => {
    const note = notesRef.current.find((item) => item.id === noteId);
    if (!note) return;
    applyChange((current) => deleteNote(current, noteId));
    setSelectedId((id) => (id === noteId ? null : id));
    showToast(`Se eliminó ${note.pitch}. Puedes recuperarla con Deshacer.`, {
      title: "Nota eliminada",
      tone: "warning"
    });
  }, [applyChange, showToast]);

  const handleSplit = useCallback((noteId) => {
    const result = splitNote(notesRef.current, noteId, Date.now());
    if (!result) {
      showToast("La nota es demasiado corta para dividirse (mínimo 0,8 s).", {
        title: "No se pudo dividir",
        tone: "warning"
      });
      return;
    }
    applyChange(result);
    showToast("La nota se dividió en dos segmentos consecutivos.", {
      title: "Nota dividida",
      tone: "success"
    });
  }, [applyChange, showToast]);

  const handleSplitAt = useCallback((noteId, time) => {
    const result = splitNoteAt(notesRef.current, noteId, time, Date.now());
    if (!result) {
      showToast("Haz clic más cerca del centro de la nota para dividirla.", {
        title: "Punto de división no válido",
        tone: "warning"
      });
      return;
    }
    applyChange(result);
    showToast("División aplicada en el punto seleccionado.", {
      title: "Nota dividida",
      tone: "success"
    });
  }, [applyChange, showToast]);

  const handleCorrect = useCallback((noteId) => {
    applyChange((current) => correctNote(current, noteId));
    showToast("Nota marcada para corrección. Usa «Aplicar corrección» para generar el audio corregido en el backend.", {
      title: "Afinación centrada",
      tone: "info"
    });
  }, [applyChange, showToast]);

  const handleSelect = useCallback((noteId) => {
    setSelectedId(noteId);
    if (window.matchMedia?.("(max-width: 980px)").matches) setInspectorOpen(true);
  }, []);

  async function handleAudioFile(file) {
    if (!file) return;
    const decoded = await audioImport.importFile(file);
    if (!decoded) return;

    setUploading(true);
    setUploadProgress(0);
    try {
      const uploadedAudio = await uploadProjectAudio(
        projectId,
        decoded.file,
        session.accessToken,
        setUploadProgress
      );
      const registeredAsset = { ...decoded, remoteId: uploadedAudio.id };
      audioLibrary.register(projectId, registeredAsset);
      setAudioAsset(registeredAsset);
      setAudioFiles((current) => [uploadedAudio, ...current]);
      setSelectedAudioId(uploadedAudio.id);
      setProjects((current) =>
        current.map((item) =>
          item.id === projectId
            ? {
                ...item,
                files: (item.files || 0) + 1,
                source: decoded.name,
                duration: formatTime(decoded.duration),
                date: "Ahora",
                status: "En edición"
              }
            : item
        )
      );
      showToast("El audio se cargó al backend y está listo para reproducirse.", {
        title: "Audio cargado",
        tone: "success"
      });
    } catch (error) {
      showToast(error.message || "No fue posible cargar el audio.", {
        title: "Error al cargar audio",
        tone: "error",
        duration: 5000
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleAbChange(mode) {
    if (mode === abMode) return;
    pendingSeekRef.current = playback.currentTime;
    if (mode === "corregido" && !correction.correctedAsset) {
      if (correction.versions.length === 0) {
        pendingSeekRef.current = null;
        showToast("Todavía no hay una versión corregida de este audio. Usa «Aplicar corrección» primero.", {
          title: "Sin versión corregida",
          tone: "warning"
        });
        return;
      }
      const loaded = await correction.loadVersion(correction.versions[0]);
      if (!loaded) {
        pendingSeekRef.current = null;
        return;
      }
    }
    setAbMode(mode);
    showToast(
      mode === "corregido"
        ? "Reproduciendo la versión corregida generada por el backend."
        : "Reproduciendo el audio original.",
      { title: mode === "corregido" ? "B · Corregido" : "A · Original", tone: "info" }
    );
  }

  useEffect(() => {
    if (pendingSeekRef.current === null) return;
    const time = pendingSeekRef.current;
    pendingSeekRef.current = null;
    window.setTimeout(() => playback.seek(time), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCorrected]);

  useEffect(() => {
    if (abMode === "corregido" && !correction.correctedAsset && !correction.isBusy) setAbMode("original");
  }, [abMode, correction.correctedAsset, correction.isBusy]);

  useEffect(() => {
    if (isDemoProject || !session?.accessToken) return undefined;
    const controller = new AbortController();
    listCorrectionEngines(session.accessToken, { signal: controller.signal })
      .then(setEngines)
      .catch(() => {});
    return () => controller.abort();
  }, [isDemoProject, session?.accessToken]);

  const correctionPreview = useMemo(() => buildCorrectionEdits(notes), [notes]);

  function handleApplyCorrection() {
    if (!selectedAudioId || !analysis.analysisId || analysis.status !== ANALYSIS_STATUS.COMPLETED) {
      showToast("Analiza el audio antes de corregir la afinación.", { title: "Falta el análisis", tone: "warning" });
      return;
    }
    setCorrectionDialogOpen(true);
  }

  async function runCorrection(settings) {
    setCorrectionDialogOpen(false);
    saveCorrectionSettings(settings);
    let edits = [];
    const localNotesNotice = [];
    if (settings.mode === "manual") {
      const built = buildCorrectionEdits(notesRef.current);
      edits = built.edits;
      if (edits.length === 0) {
        showToast("No hay notas del análisis con tono detectable para corregir.", { title: "Sin notas", tone: "warning" });
        return;
      }
      if (built.unbackedSplits > 0) localNotesNotice.push(`${built.unbackedSplits} segmento(s) dividido(s)`);
      if (built.timingEdited > 0) localNotesNotice.push(`${built.timingEdited} ajuste(s) de tiempo`);
      if (built.driftEdited > 0) localNotesNotice.push(`${built.driftEdited} estabilización(es) de deriva`);
      if (built.truncated) localNotesNotice.push("solo se envían las primeras 64 notas");
    }
    const payload = buildCorrectionPayload({
      analysisId: analysis.analysisId,
      settings,
      edits,
      defaultEngine: engines?.default || "psola"
    });
    const label = describeCorrection(settings);
    const scopeSuffix = localNotesNotice.length
      ? ` Nota: ${localNotesNotice.join(", ")}; el backend corrige los segmentos originales del análisis.`
      : "";
    showToast(`${label}.${scopeSuffix}`, {
      title: "Corrección solicitada",
      tone: "info",
      duration: localNotesNotice.length ? 6800 : 4200
    });
    const result = await correction.apply(payload, { label });
    if (result?.nothingToCorrect) {
      showToast(result.message || "Ya está afinado con esa escala: no hay nada que corregir.", {
        title: "¡Ya está afinado!",
        tone: "success"
      });
      return;
    }
    if (result) {
      pendingSeekRef.current = playback.currentTime;
      setAbMode("corregido");
      showToast("La versión corregida está lista. Alterna A/B para comparar.", { title: "Corrección completada", tone: "success" });
    }
  }

  async function handleDeleteAudio() {
    const target = audioFiles.find((item) => item.id === selectedAudioId);
    if (!target || !session?.accessToken) return;
    if (!window.confirm(`¿Eliminar «${target.original_filename}» y sus versiones del backend? Esta acción no se puede deshacer.`)) return;
    try {
      await deleteAudioFile(target.id, session.accessToken);
      const remaining = audioFiles.filter((item) => item.id !== target.id);
      setAudioFiles(remaining);
      analysisRepository.clear(target.id);
      if (audioLibrary.get(projectId)?.remoteId === target.id) audioLibrary.remove(projectId);
      setAudioAsset(null);
      setSelectedAudioId("");
      setAbMode("original");
      setProjects((current) => current.map((item) => item.id === projectId
        ? {
            ...item,
            files: remaining.length,
            source: remaining[0]?.original_filename || "Sin archivo",
            duration: remaining.length
              ? (Number.isFinite(Number(remaining[0]?.duration_seconds)) ? formatTime(remaining[0].duration_seconds) : item.duration)
              : "00:00"
          }
        : item));
      showToast("El audio se eliminó del backend.", { title: "Audio eliminado", tone: "success" });
      if (remaining[0]) loadExistingAudio(remaining[0]);
    } catch (error) {
      showToast(error.message || "No se pudo eliminar el audio.", { title: "Error al eliminar", tone: "error" });
    }
  }

  function handleExport() {
    if (showCorrected && correction.correctedAsset?.file) {
      const safeName = project.name.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "dolean";
      downloadBlob(correction.correctedAsset.file, `${safeName}-corregido.wav`);
      showToast("Se descargó la versión corregida generada por el backend.", { title: "WAV corregido exportado", tone: "success" });
      return;
    }
    if (!audioAsset?.audioBuffer) {
      showToast("Importa o graba un audio real para exportar un WAV. La forma de onda de demostración no contiene audio.", {
        title: "Sin audio para exportar",
        tone: "warning",
        duration: 4200
      });
      return;
    }

    setExporting(true);
    window.setTimeout(() => {
      try {
        const wav = audioBufferToWav(audioAsset.audioBuffer);
        const safeName = project.name.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "dolean";
        downloadBlob(wav, `${safeName}.wav`);
        showToast("Se exportó el audio original (A). Cambia a B para exportar la versión corregida.", {
          title: "WAV exportado",
          tone: "info",
          duration: 4600
        });
      } catch {
        showToast("No fue posible generar el archivo WAV.", {
          title: "Error de exportación",
          tone: "error"
        });
      } finally {
        setExporting(false);
      }
    }, 120);
  }

  useEffect(() => {
    const nextNotes = resolveEditorNotes({
      isDemoProject,
      demoNotes: loadProjectNotes(projectId)
    });
    setNotes(nextNotes);
    notesRef.current = nextNotes;
    setSelectedId(isDemoProject ? (nextNotes[3]?.id ?? nextNotes[0]?.id ?? null) : null);
    setPitchRows(defaultPitchRows);
    setHistory({ past: [], future: [] });
    historyRef.current = { past: [], future: [] };
    editSnapshotRef.current = null;
    analysisNotesKeyRef.current = null;
    analysisSourceRef.current = null;
    setSaveState("saved");
    setAudioAsset(audioLibrary.get(projectId));
    setAudioFiles([]);
    setSelectedAudioId(audioLibrary.get(projectId)?.remoteId || "");
    setRemoteAudioLoading(false);
    setTool("select");
    setZoom(1);
  }, [projectId, isDemoProject]);

  useEffect(() => {
    if (isDemoProject) return;
    analysisNotesKeyRef.current = null;
    analysisSourceRef.current = null;
    notesRef.current = [];
    setNotes([]);
    setPitchRows(defaultPitchRows);
    setSelectedId(null);
    const emptyHistory = { past: [], future: [] };
    historyRef.current = emptyHistory;
    setHistory(emptyHistory);
    editSnapshotRef.current = null;
    setSaveState("saved");
  }, [projectId, selectedAudioId, isDemoProject]);

  useEffect(() => {
    if (isDemoProject || !analysis.analysis) return;

    const mapped = analysis.analysis;
    const analysisId = mapped.id;
    const key = `${analysisId}:${mapped.updatedAt || ""}:${mapped.rawNotesCount}:${mapped.notes.length}`;
    if (analysisNotesKeyRef.current === key) return;

    const storedSource = noteRepository.getSource(projectId);
    const storedNotes = noteRepository.getStored(projectId);
    const restoredNotes = mapped.notes.length > 0
      && storedSource === analysisId
      && Array.isArray(storedNotes)
      && storedNotes.length
      ? storedNotes
      : null;
    const nextNotes = restoredNotes || mapped.notes;

    analysisNotesKeyRef.current = key;
    analysisSourceRef.current = analysisId;

    if (saveStateRef.current === "dirty" && notesRef.current.length > 0) {
      showToast(
        "El nuevo análisis está listo, pero se conservaron tus cambios locales sin guardar. Guarda o reanaliza cuando decidas aplicarlo.",
        { title: "Análisis listo", tone: "info", duration: 6000 }
      );
      return;
    }

    notesRef.current = nextNotes;
    setNotes(nextNotes);
    setPitchRows(mapped.pitchRows?.length ? mapped.pitchRows : defaultPitchRows);
    setSelectedId((current) => (
      nextNotes.some((note) => String(note.id) === String(current))
        ? current
        : nextNotes[0]?.id ?? null
    ));
    const emptyHistory = { past: [], future: [] };
    historyRef.current = emptyHistory;
    setHistory(emptyHistory);
    editSnapshotRef.current = null;
    setSaveState("saved");

    if (mapped.invalidNoteCount > 0 && mapped.notes.length > 0) {
      showToast(
        `Se omitieron ${mapped.invalidNoteCount} nota(s) con datos incompletos; el resto se muestra con valores reales.`,
        { title: "Datos parciales", tone: "warning", duration: 5000 }
      );
    }
  }, [analysis.analysis, isDemoProject, projectId, showToast]);

  useEffect(() => {
    if (isDemoProject) {
      setAudioFiles([]);
      return undefined;
    }

    let active = true;
    remoteAudioControllerRef.current?.abort();
    const controller = new AbortController();
    remoteAudioControllerRef.current = controller;
    listProjectAudio(projectId, session.accessToken, { signal: controller.signal })
      .then(async (response) => {
        if (!active) return;
        const files = response.items || [];
        setAudioFiles(files);
        const cached = audioLibrary.get(projectId);
        if (cached?.remoteId && files.some((file) => file.id === cached.remoteId)) {
          setAudioAsset(cached);
          setSelectedAudioId(cached.remoteId);
          return;
        }
        if (files.length === 0) return;

        const analyzedFile = files.find((file) => analysisRepository.get(file.id)?.analysisId);
        const targetFile = analyzedFile || files[0];
        setRemoteAudioLoading(true);
        try {
          const file = await downloadProjectAudio(targetFile, session.accessToken, {
            signal: controller.signal
          });
          const decoded = await audioImport.importFile(file);
          if (!active || !decoded) return;
          const asset = { ...decoded, remoteId: targetFile.id };
          audioLibrary.register(projectId, asset);
          setAudioAsset(asset);
          setSelectedAudioId(targetFile.id);
          setProjects((current) =>
            current.map((item) =>
              item.id === projectId
                ? {
                    ...item,
                    files: files.length,
                    source: asset.name,
                    duration: formatTime(asset.duration)
                  }
                : item
            )
          );
        } finally {
          if (active) setRemoteAudioLoading(false);
        }
      })
      .catch((error) => {
        if (active) {
          showToast(error.message || "No fue posible consultar los audios guardados.", {
            title: "Error al cargar audios",
            tone: "error",
            duration: 5000
          });
        }
      });
    return () => {
      active = false;
      controller.abort();
      if (remoteAudioControllerRef.current === controller) {
        remoteAudioControllerRef.current = null;
      }
    };
  }, [projectId, session.accessToken, isDemoProject]);

  useEffect(() => {
    if (audioImport.status === "error" && audioImport.error) {
      showToast(audioImport.error, {
        title: "Audio no compatible",
        tone: "error",
        duration: 4200
      });
    }
  }, [audioImport.status, audioImport.error, showToast]);

  useEffect(() => {
    if (playback.playbackError) {
      showToast(playback.playbackError, {
        title: "No se pudo reproducir",
        tone: "error",
        duration: 5000
      });
    }
  }, [playback.playbackError, showToast]);

  useEffect(() => {
    function handleShortcut(event) {
      const target = event.target;
      const isField =
        target instanceof HTMLElement &&
        (target.matches("input, textarea, select") || target.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveProject();
        return;
      }

      if (isField) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedId !== null) {
          event.preventDefault();
          handleDelete(selectedId);
        }
        return;
      }

      const shortcutTools = { v: "select", m: "move", s: "split", r: "resize" };
      const shortcutTool = shortcutTools[event.key.toLowerCase()];
      if (shortcutTool) setTool(shortcutTool);
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [handleDelete, redo, saveProject, selectedId, undo]);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  let analysisHint = "";
  if (!selectedAudioId) {
    analysisHint = "Este proyecto no tiene audio guardado. Carga un archivo para poder analizarlo.";
  } else if (analysis.status === ANALYSIS_STATUS.IDLE) {
    analysisHint = "El audio está listo. Ejecuta el análisis para cargar las notas detectadas por el backend.";
  } else if (analysis.status === ANALYSIS_STATUS.LOADING) {
    analysisHint = "Recuperando el análisis guardado para este archivo de audio…";
  } else if (analysis.status === ANALYSIS_STATUS.STARTING) {
    analysisHint = "Solicitando el análisis al backend…";
  } else if (analysis.status === ANALYSIS_STATUS.PENDING) {
    analysisHint = "El trabajo está en cola. La vista se actualizará automáticamente.";
  } else if (analysis.status === ANALYSIS_STATUS.PROCESSING) {
    analysisHint = "El backend está procesando el audio. Puedes seguir usando el editor mientras termina.";
  } else if (analysis.status === ANALYSIS_STATUS.COMPLETED) {
    analysisHint = `${analysis.analysis?.notes.length || 0} nota(s) detectadas con datos reales. Los cambios que hagas se guardan localmente.`;
  } else if (analysis.status === ANALYSIS_STATUS.EMPTY) {
    analysisHint = "El backend completó el análisis, pero no detectó notas vocales en este audio.";
  } else if (analysis.status === ANALYSIS_STATUS.CANCELLED) {
    analysisHint =
      "Se detuvieron el polling y las solicitudes de este navegador. El backend puede continuar un trabajo ya aceptado; al volver a abrir el audio se recupera su resultado.";
  } else {
    analysisHint = analysis.error || "No fue posible obtener el análisis.";
  }

  const canResumeAnalysis = analysis.status === ANALYSIS_STATUS.CANCELLED && analysis.hasReference;
  const analysisAction = (isAnalysisError(analysis.status) || canResumeAnalysis) && analysis.hasReference
    ? analysis.retry
    : analysis.start;
  const analysisActionLabel = analysis.isBusy
    ? "Procesando…"
    : canResumeAnalysis
      ? "Reanudar consulta"
    : isAnalysisError(analysis.status)
      ? "Reintentar"
      : analysis.analysis
        ? "Reanalizar"
        : "Analizar audio";
  const analysisIcon = analysis.isBusy
    ? <RefreshCw size={13} className="analysis-spin" />
    : isAnalysisError(analysis.status)
      ? <AlertTriangle size={13} />
      : analysis.status === ANALYSIS_STATUS.COMPLETED
        ? <CheckCircle2 size={13} />
        : <Activity size={13} />;

  return (
    <div className={`editor-shell ${inspectorOpen ? "inspector-open" : "inspector-closed"}`}>
      <StudioTopbar
        project={project}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onBack={() => navigate("/app/projects")}
        onSettings={() => navigate("/app/settings")}
        onAnalysis={() => navigate(
          `/app/analysis/${project.id}${selectedAudioId ? `?audioFileId=${encodeURIComponent(selectedAudioId)}` : ""}`
        )}
        onSave={saveProject}
        onToggleInspector={() => setInspectorOpen((value) => !value)}
        inspectorOpen={inspectorOpen}
        saveState={saveState}
      />

      <div className="editor-layout">
        <ToolRail
          tool={tool}
          onToolChange={setTool}
          zoom={zoom}
          onZoomIn={() => setZoom((value) => Math.min(2.4, value + 0.2))}
          onZoomOut={() => setZoom((value) => Math.max(1, value - 0.2))}
          onZoomReset={() => setZoom(1)}
        />

        <main className="editor-center" aria-label="Editor de piano roll">
          <section className="timeline-panel">
            <div className="timeline-panel-head">
              <div className="timeline-title">
                <span className="timeline-title-icon"><Music2 size={15} /></span>
                <div>
                  <span className="section-kicker">EDITOR DE AFINACIÓN</span>
                  <h2>Piano roll</h2>
                </div>
              </div>

              <div className="piano-legend" aria-label="Leyenda del piano roll">
                <span><i className="legend-note" /> Nota</span>
                <span><i className="legend-selected" /> Seleccionada</span>
                <span><i className="legend-corrected" /> Corregida</span>
              </div>

              {audioFiles.length > 0 && (
                <label className="existing-audio-select">
                  <span className="sr-only">Audio guardado del proyecto</span>
                  <select
                    value={selectedAudioId}
                    onChange={(event) => {
                      const selected = audioFiles.find((item) => item.id === event.target.value);
                      loadExistingAudio(selected);
                    }}
                    disabled={remoteAudioLoading || uploading}
                    aria-label="Seleccionar audio guardado del proyecto"
                  >
                    {audioFiles.map((file) => (
                      <option key={file.id} value={file.id}>{file.original_filename}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleDeleteAudio}
                    disabled={!selectedAudioId || remoteAudioLoading || uploading || correction.isBusy}
                    title="Eliminar este audio del backend"
                    aria-label="Eliminar audio seleccionado"
                  >
                    <Trash2 size={13} />
                  </button>
                </label>
              )}

              <span className="tool-hint">{TOOL_HINTS[tool]}</span>
            </div>

            {!isDemoProject && (
              <div className={`editor-analysis-bar status-${analysis.status}`} aria-live="polite">
                <span className="editor-analysis-icon">{analysisIcon}</span>
                <div className="editor-analysis-copy">
                  <strong>{analysis.statusLabel}</strong>
                  <span>{analysisHint}</span>
                </div>
                <div className="editor-analysis-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={analysisAction}
                    disabled={!selectedAudioId || analysis.isBusy}
                  >
                    {analysisIcon}
                    {analysisActionLabel}
                  </button>
                  {analysis.isBusy && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={analysis.cancel}
                    >
                      <X size={13} /> Cancelar
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-sm ${showPitchTrack ? "btn-secondary" : "btn-ghost"}`}
                    onClick={() => setShowPitchTrack((value) => !value)}
                    aria-pressed={showPitchTrack}
                    disabled={!selectedAudioId}
                    title="Mostrar u ocultar la trayectoria F0 del análisis"
                  >
                    <Activity size={13} /> Trayectoria F0
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => navigate(`/app/analysis/${project.id}${selectedAudioId ? `?audioFileId=${encodeURIComponent(selectedAudioId)}` : ""}`)}
                  >
                    Ver análisis
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleApplyCorrection}
                    disabled={!selectedAudioId || analysis.status !== ANALYSIS_STATUS.COMPLETED || correction.isBusy || analysis.isBusy}
                    title="Genera en el backend una versión con la afinación corregida"
                  >
                    {correction.isBusy ? <RefreshCw size={13} className="analysis-spin" /> : <Wand2 size={13} />}
                    {correction.isBusy ? "Corrigiendo…" : "Corregir afinación…"}
                  </button>
                  {correction.isBusy && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={correction.cancel}>
                      <X size={13} /> Detener
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isDemoProject && selectedAudioId && (correction.status !== CORRECTION_STATUS.IDLE || correction.versions.length > 0) && (
              <div className={`editor-analysis-bar correction-bar status-${correction.status}`} aria-live="polite">
                <span className="editor-analysis-icon"><Wand2 size={13} /></span>
                <div className="editor-analysis-copy">
                  <strong>
                    {correction.status === CORRECTION_STATUS.REQUESTING && "Solicitando corrección…"}
                    {correction.status === CORRECTION_STATUS.PROCESSING && `Corrigiendo en el servidor… ${correction.startedAt ? `${Math.max(0, Math.round((Date.now() - correction.startedAt) / 1000))} s` : ""}`}
                    {correction.status === CORRECTION_STATUS.LOADING && "Descargando versión corregida…"}
                    {correction.status === CORRECTION_STATUS.READY && "Versión corregida lista"}
                    {correction.status === CORRECTION_STATUS.ERROR && "Error en la corrección"}
                    {correction.status === CORRECTION_STATUS.IDLE && `${correction.versions.length} versión(es) corregida(s) disponibles`}
                  </strong>
                  <span>
                    {correction.status === CORRECTION_STATUS.ERROR
                      ? correction.error
                      : correction.activeVersion
                        ? `${correctionLabel(correction.activeVersion.correction_request_id) || `Versión ${String(correction.activeVersion.id).slice(0, 8)}`}${describeQuality(correction.activeVersion.quality) ? ` · ${describeQuality(correction.activeVersion.quality)}` : ""} · ${Math.round((correction.activeVersion.size_bytes || 0) / 1024)} KB · usa A/B para comparar.`
                        : "Selecciona B en el transporte para escuchar la versión corregida."}
                  </span>
                  {correction.notice && <span className="correction-notice">{correction.notice}</span>}
                </div>
                {correction.versions.length > 0 && (
                  <label className="existing-audio-select">
                    <span className="sr-only">Versión corregida</span>
                    <select
                      value={correction.activeVersion?.id || ""}
                      onChange={(event) => event.target.value && correction.loadVersion(event.target.value)}
                      disabled={correction.isBusy}
                      aria-label="Seleccionar versión corregida"
                    >
                      <option value="">Elegir versión…</option>
                      {correction.versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {new Date(version.created_at).toLocaleString()}
                          {correctionLabel(version.correction_request_id) ? ` · ${correctionLabel(version.correction_request_id)}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            <div className="timeline-scroll" tabIndex={-1}>
              <div className="timeline-stage" style={{ width: `${zoom * 100}%` }}>
                <WaveformTimeline
                  peaks={visiblePeaks}
                  duration={timelineDuration}
                  currentTime={playback.currentTime}
                  abMode={abMode}
                  fileName={audioAsset?.name}
                  hasAudio={Boolean(audioAsset)}
                  demoFallback={isDemoProject}
                  importing={
                    audioImport.status === "loading" || remoteAudioLoading || uploading
                  }
                  onSeek={playback.seek}
                  onImport={() => fileInputRef.current?.click()}
                />
                {!isDemoProject && showPitchTrack && (
                  <PitchTrajectory
                    segments={pitchSegments}
                    duration={timelineDuration}
                    currentTime={playback.currentTime}
                    selectedId={selectedId}
                    height={120}
                    emptyMessage="Ejecuta «Analizar audio» para visualizar la trayectoria F0."
                    onSeek={playback.seek}
                    onSelect={handleSelect}
                  />
                )}
                <PianoRoll
                  notes={notes}
                  pitchRows={pitchRows}
                  selectedId={selectedId}
                  tool={tool}
                  totalDuration={timelineDuration}
                  currentTime={playback.currentTime}
                  emptyMessage={
                    isDemoProject
                      ? ""
                      : "No hay notas detectadas. Ejecuta «Analizar audio» para obtener resultados reales."
                  }
                  onSelect={handleSelect}
                  onClearSelection={() => setSelectedId(null)}
                  onSeek={playback.seek}
                  onEditStart={beginEdit}
                  onEditEnd={endEdit}
                  onPreviewNote={previewNote}
                  onCommitNote={commitNote}
                  onSplitNoteAt={handleSplitAt}
                  onDeleteNote={handleDelete}
                />
              </div>
            </div>
          </section>

          <TransportBar
            duration={timelineDuration}
            currentTime={playback.currentTime}
            isPlaying={playback.isPlaying}
            abMode={abMode}
            volume={playback.volume}
            exporting={exporting}
            onTogglePlay={playback.toggle}
            onStop={playback.stop}
            onGoStart={() => playback.seek(0)}
            onGoEnd={() => playback.seek(timelineDuration)}
            onSeek={playback.seek}
            onAbChange={handleAbChange}
            onVolume={playback.setVolume}
            onExport={handleExport}
          />
          {uploading && (
            <div className="upload-progress editor-upload-progress" role="status" aria-live="polite">
              <span>Subiendo audio al backend… {uploadProgress}%</span>
              <progress max="100" value={uploadProgress} aria-label="Progreso de carga de audio" />
            </div>
          )}
        </main>

        {inspectorOpen && (
          <NoteInspector
            note={selectedNote}
            pitchRows={pitchRows}
            totalDuration={timelineDuration}
            onPreview={previewNote}
            onCommit={commitNote}
            onEditStart={beginEdit}
            onEditEnd={endEdit}
            onSetPitch={commitPitch}
            onPreviewDrift={previewDrift}
            onCommitDrift={commitDrift}
            onSplit={handleSplit}
            onDelete={handleDelete}
            onCorrect={handleCorrect}
            onClose={() => setInspectorOpen(false)}
          />
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={AUDIO_ACCEPT}
        className="sr-only"
        aria-label="Seleccionar archivo de audio para el editor"
        onChange={(event) => {
          handleAudioFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {correctionDialogOpen && (
        <CorrectionDialog
          initialSettings={{
            ...loadCorrectionSettings(),
            // Si el usuario editó notas en el piano roll, lo natural es corregir esas notas.
            ...(correctionPreview.mode === "edited" ? { mode: "manual" } : {})
          }}
          engines={engines}
          detectedKeyLabel={analysis.analysis?.keyLabel || ""}
          manualCount={correctionPreview.edits.length}
          editedCount={correctionPreview.mode === "edited" ? correctionPreview.edits.length : 0}
          durationSeconds={audioAsset?.duration || analysisDuration}
          onCancel={() => setCorrectionDialogOpen(false)}
          onSubmit={runCorrection}
        />
      )}
      <Toast {...(toast || {})} onClose={dismissToast} />
    </div>
  );
}
