import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FolderOpen,
  Gauge,
  KeyRound,
  Music2,
  Pencil,
  RefreshCw,
  Target,
  X
} from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ANALYSIS_STATUS,
  buildPitchSegments,
  centsTone,
  isAnalysisError,
  noteNameToSolfeo,
  scoreTone
} from "../../../entities/analysis";
import { useAnalysisKey } from "../../../features/analyze-audio";
import { TONICS } from "../../../features/correct-audio/model/correctionSettings.js";
import { pitchRows as defaultPitchRows } from "../../../entities/note";
import { seedProjects, useProjects } from "../../../entities/project";
import { useSession } from "../../../entities/user";
import { usePlayback } from "../../../features/transport";
import { formatCents, formatFileSize, formatFrequency, formatTime, formatTimePrecise } from "../../../shared/lib/format";
import { Spinner } from "../../../shared/ui";
import { NoteInspector } from "../../../widgets/note-inspector";
import { PianoRoll } from "../../../widgets/piano-roll";
import { PitchTrajectory } from "../../../widgets/pitch-trajectory";
import { TransportBar } from "../../../widgets/transport-bar";
import { WaveformTimeline } from "../../../widgets/waveform-timeline";
import { useAnalysisPageData } from "../model/useAnalysisPageData";

export function AnalysisPage() {
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { projects } = useProjects();
  const { session } = useSession();
  const project =
    projects.find((item) => item.id === projectId) ||
    seedProjects.find((item) => item.id === projectId) ||
    null;
  const isDemoProject = seedProjects.some((item) => item.id === projectId);
  const projectName = project?.name || "Proyecto";

  const data = useAnalysisPageData({
    projectId,
    accessToken: session?.accessToken,
    preferredAudioId: searchParams.get("audioFileId") || "",
    enabled: !isDemoProject
  });
  const { analysis, audioAsset, selectedAudio, selectedAudioId } = data;

  const notes = useMemo(() => analysis.analysis?.notes || [], [analysis.analysis]);
  const pitchRows = useMemo(() => (
    analysis.analysis?.pitchRows?.length ? analysis.analysis.pitchRows : defaultPitchRows
  ), [analysis.analysis]);
  const pitchSegments = useMemo(() => buildPitchSegments(notes), [notes]);

  const timelineDuration = Math.max(
    1,
    Number(analysis.analysis?.durationSeconds)
      || Number(selectedAudio?.duration_seconds)
      || Number(audioAsset?.duration)
      || 1
  );

  const playback = usePlayback({ duration: timelineDuration, audioUrl: audioAsset?.url });
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    setSelectedId((current) => (
      notes.some((note) => String(note.id) === String(current))
        ? current
        : notes[0]?.id ?? null
    ));
  }, [notes]);

  const selectedNote = notes.find((note) => String(note.id) === String(selectedId)) || null;
  const [keyScale, setKeyScale] = useState({ scale: "detected", tonic: "C", mode: "major" });
  const keyInfo = useAnalysisKey({
    analysisId: analysis.analysisId,
    accessToken: session?.accessToken,
    ...keyScale,
    enabled: analysis.status === ANALYSIS_STATUS.COMPLETED
  });
  const suggestions = keyInfo.data?.suggestionsByNote || {};
  const result = analysis.analysis;
  const metrics = useMemo(() => buildMetrics(notes, timelineDuration), [notes, timelineDuration]);
  const statusError = isAnalysisError(analysis.status);
  const statusTone = analysis.isBusy
    ? "is-loading"
    : analysis.status === ANALYSIS_STATUS.COMPLETED
      ? "is-ok"
      : analysis.status === ANALYSIS_STATUS.EMPTY
        ? "is-empty"
        : statusError
          ? "is-error"
          : "is-idle";

  let statusTitle = analysis.statusLabel;
  let statusDetail = analysis.error;
  if (analysis.status === ANALYSIS_STATUS.IDLE) {
    statusTitle = "Audio listo para analizar";
    statusDetail = selectedAudio
      ? `${selectedAudio.original_filename} está disponible. Pulsa «Analizar audio» para obtener las notas reales.`
      : "Selecciona un audio del proyecto para iniciar el análisis.";
  } else if (analysis.status === ANALYSIS_STATUS.LOADING) {
    statusTitle = "Consultando análisis guardado";
    statusDetail = analysis.notesStatus === "loading"
      ? "El análisis terminó. Recuperando la lista de notas del backend…"
      : "Recuperando el estado del análisis asociado a este audio en este navegador…";
  } else if (analysis.status === ANALYSIS_STATUS.STARTING) {
    statusTitle = "Iniciando análisis";
    statusDetail = "El backend está creando el trabajo de análisis de afinación.";
  } else if (analysis.status === ANALYSIS_STATUS.PENDING) {
    statusTitle = "Análisis en cola";
    statusDetail = "El trabajo espera un worker. La consulta se actualiza automáticamente.";
  } else if (analysis.status === ANALYSIS_STATUS.PROCESSING) {
    statusTitle = "Procesando audio";
    statusDetail = "El backend está detectando la frecuencia fundamental y las notas del audio.";
  } else if (analysis.status === ANALYSIS_STATUS.COMPLETED) {
    statusTitle = "Análisis completado";
    statusDetail = `${notes.length} nota(s) recuperadas con los valores disponibles del backend.`;
    if (analysis.analysis?.invalidNoteCount > 0) {
      statusDetail += ` Se omitieron ${analysis.analysis.invalidNoteCount} nota(s) con datos incompletos.`;
    }
  } else if (analysis.status === ANALYSIS_STATUS.EMPTY) {
    statusTitle = "Análisis completado sin notas";
    statusDetail = "El backend procesó el audio, pero no detectó notas vocales en este archivo.";
  } else if (analysis.status === ANALYSIS_STATUS.CANCELLED) {
    statusTitle = "Consulta cancelada";
    statusDetail =
      "Se detuvieron el polling y las solicitudes de este navegador. El backend puede continuar un trabajo ya aceptado; al volver a abrir el audio se recupera su resultado.";
  } else if (statusError) {
    statusTitle = analysis.statusLabel;
    statusDetail = analysis.error || "No fue posible obtener el análisis.";
    if (analysis.analysis) {
      statusDetail += " Se mantiene visible el último resultado disponible.";
    }
  }

  const canResume = analysis.status === ANALYSIS_STATUS.CANCELLED && analysis.hasReference;
  const analysisAction = (statusError || canResume) && analysis.hasReference
    ? analysis.retry
    : analysis.start;
  const analysisActionLabel = analysis.isBusy
    ? "Procesando…"
    : canResume
      ? "Reanudar consulta"
    : statusError
      ? "Reintentar"
      : analysis.analysis
        ? "Reanalizar"
        : "Analizar audio";
  const statusIcon = analysis.isBusy
    ? <RefreshCw size={18} className="analysis-spin" />
    : analysis.status === ANALYSIS_STATUS.COMPLETED
      ? <CheckCircle2 size={18} />
      : analysis.status === ANALYSIS_STATUS.EMPTY
        ? <Activity size={18} />
        : statusError
          ? <AlertTriangle size={18} />
          : <Clock3 size={18} />;

  const f0EmptyMessage = analysis.isBusy
    ? "La trayectoria F0 aparecerá cuando finalice el análisis."
    : analysis.status === ANALYSIS_STATUS.EMPTY
      ? "El análisis no detectó frecuencia fundamental."
      : notes.length > 0
        ? "Las notas detectadas no incluyen frecuencia fundamental."
        : "Ejecuta el análisis del audio para ver la trayectoria F0.";

  const pianoEmptyMessage = analysis.notesStatus === "loading"
    ? "Análisis completado. Recuperando notas del backend…"
    : analysis.notesStatus === "error"
      ? "El análisis está completado, pero no fue posible recuperar sus notas. Reintenta la consulta."
      : analysis.notesStatus === "invalid"
        ? "El backend devolvió una estructura de notas inválida."
        : analysis.status === ANALYSIS_STATUS.INVALID
          ? "El análisis devolvió segmentos, pero ninguno contiene tiempos y altura válidos."
        : analysis.isBusy
          ? "El análisis está en curso. Las notas aparecerán al completarse."
          : analysis.status === ANALYSIS_STATUS.EMPTY
            ? "El backend completó el análisis sin notas."
            : "Ejecuta «Analizar audio» para cargar las notas detectadas.";

  const hasVisualData = Boolean(audioAsset || analysis.analysis);
  const showTransport = Boolean(audioAsset);

  return (
    <section className="page-section analysis-page">
      <div className="page-title-row">
        <div>
          <span className="section-kicker">RESULTADOS DEL ANÁLISIS</span>
          <h1>Análisis de afinación</h1>
          <p>
            {projectName}
            {selectedAudio ? ` · ${selectedAudio.original_filename}` : ""}
            {analysis.analysisId ? ` · análisis ${analysis.analysisId.slice(0, 8)}` : ""}
          </p>
        </div>
        <div className="page-title-actions">
          <button className="btn btn-ghost" onClick={() => navigate("/app/projects")}>
            <FolderOpen size={15} /> Proyectos
          </button>
          <button className="btn btn-primary" onClick={() => navigate(`/app/editor/${projectId}`)}>
            <Pencil size={15} /> Abrir editor
          </button>
        </div>
      </div>

      {isDemoProject ? (
        <div className="empty-state analysis-empty-card">
          <div className="empty-icon"><Music2 size={22} /></div>
          <h3>Proyecto de demostración</h3>
          <p>
            Los proyectos demo conservan notas de ejemplo y no tienen audio asociado en el backend.
            Para ejecutar el análisis real, crea un proyecto y carga un WAV o MP3.
          </p>
          <div className="empty-actions">
            <button className="btn btn-primary" onClick={() => navigate(`/app/editor/${projectId}`)}>
              <Pencil size={15} /> Abrir editor demo
            </button>
          </div>
        </div>
      ) : data.listStatus === "loading" && !data.audioFiles.length ? (
        <div className="panel-card analysis-loading-card" role="status">
          <Spinner label="Consultando audios del proyecto" />
          <div>
            <strong>Consultando audios del proyecto…</strong>
            <span>Seleccionando el archivo que se analizará.</span>
          </div>
        </div>
      ) : data.listStatus === "error" ? (
        <div className="empty-state analysis-empty-card">
          <div className="empty-icon"><AlertTriangle size={22} /></div>
          <h3>No se pudo consultar el proyecto</h3>
          <p>{data.listError}</p>
          <div className="empty-actions">
            <button className="btn btn-secondary" onClick={data.reloadAudioFiles}>
              <RefreshCw size={14} /> Reintentar
            </button>
          </div>
        </div>
      ) : !data.audioFiles.length ? (
        <div className="empty-state analysis-empty-card">
          <div className="empty-icon"><Music2 size={22} /></div>
          <h3>Este proyecto no tiene audio</h3>
          <p>
            El análisis de afinación necesita un archivo WAV o MP3 cargado en el backend.
            Abre el editor para importar o grabar un audio.
          </p>
          <div className="empty-actions">
            <button className="btn btn-primary" onClick={() => navigate(`/app/editor/${projectId}`)}>
              <Pencil size={15} /> Abrir editor
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="analysis-toolbar">
            <label className="analysis-audio-select">
              <span>Audio del análisis</span>
              <select
                value={selectedAudioId}
                onChange={(event) => data.selectAudio(event.target.value)}
                disabled={analysis.isBusy}
              >
                {data.audioFiles.map((file) => (
                  <option key={file.id} value={file.id}>{file.original_filename}</option>
                ))}
              </select>
            </label>
            {selectedAudio && (
              <span className="analysis-audio-meta mono">
                {formatFileSize(selectedAudio.size_bytes)}
                {Number.isFinite(Number(selectedAudio.duration_seconds))
                  ? ` · ${formatTime(selectedAudio.duration_seconds)}`
                  : ""}
                {selectedAudio.normalized_sample_rate
                  ? ` · ${Math.round(selectedAudio.normalized_sample_rate / 100) / 10} kHz`
                  : ""}
              </span>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm analysis-refresh"
              onClick={data.reloadAudioFiles}
              disabled={analysis.isBusy || data.audioLoading}
            >
              <RefreshCw size={13} /> Actualizar audios
            </button>
          </div>

          <div className={`analysis-status ${statusTone}`} aria-live="polite">
            <div className={`status-check ${statusTone}`}>{statusIcon}</div>
            <div className="analysis-status-copy">
              <strong>{statusTitle}</strong>
              <span>{statusDetail}</span>
              {analysis.analysisId && (
                <span className="analysis-reference mono">
                  análisis {analysis.analysisId.slice(0, 8)}
                  {analysis.jobId ? ` · trabajo ${analysis.jobId.slice(0, 8)}` : ""}
                </span>
              )}
            </div>
            <span className={`analysis-status-pill ${statusTone}`}>{analysis.statusLabel}</span>
            <div className="analysis-status-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={analysisAction}
                disabled={!selectedAudioId || analysis.isBusy}
              >
                {analysis.isBusy ? <RefreshCw size={13} className="analysis-spin" /> : <Activity size={13} />}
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
            </div>
          </div>

          <div className="metric-grid">
            <Metric
              label="Puntuación"
              value={Number.isFinite(result?.tuningScore) ? Math.round(result.tuningScore) : "—"}
              suffix={Number.isFinite(result?.tuningScore) ? "/ 100" : ""}
              note={result?.scoreLabel
                ? `${result.scoreLabel}${result.scoredNotes !== null ? ` · ${result.scoredNotes} nota(s) puntuadas` : ""}`
                : result ? `${notes.length} nota(s) detectadas` : "Sin análisis ejecutado"}
              icon={Gauge}
              tone={scoreTone(result?.tuningScore)}
            />
            <Metric
              label="Tiempo afinado"
              value={Number.isFinite(result?.inTuneRatio) ? Math.round(result.inTuneRatio * 100) : "—"}
              suffix={Number.isFinite(result?.inTuneRatio) ? "%" : ""}
              note="Tiempo cantado dentro de ±20 cents"
              icon={Target}
            />
            <Metric
              label="Desvío medio"
              value={Number.isFinite(result?.meanAbsCents)
                ? result.meanAbsCents.toFixed(1)
                : metrics.averageCents === null ? "—" : metrics.averageCents.toFixed(1)}
              suffix={Number.isFinite(result?.meanAbsCents) || metrics.averageCents !== null ? "cents" : ""}
              note={metrics.centsCount ? `${metrics.cleanNotes} de ${metrics.centsCount} notas dentro de ±10 c` : "Sin datos de desviación"}
              icon={Activity}
            />
            <Metric
              label="Tonalidad"
              value={result?.keyLabel || keyInfo.data?.detected?.label || "—"}
              note={Number.isFinite(result?.keyConfidence)
                ? `Confianza ${Math.round(result.keyConfidence * 100)} %`
                : result ? "No concluyente" : "Sin análisis ejecutado"}
              icon={KeyRound}
              small
            />
          </div>

          <div className="panel-card analysis-visual-card">
            <div className="analysis-visual-head">
              <div>
                <span className="section-kicker">REPRESENTACIÓN DEL AUDIO REAL</span>
                <h2>Forma de onda, F0 y piano roll</h2>
                <p>
                  {metrics.cleanNotes} de {notes.length} notas dentro de ±10 cents.
                  {Number.isFinite(result?.inTuneRatio) ? ` ${Math.round(result.inTuneRatio * 100)} % del tiempo dentro de ±20 cents.` : ""}
                  {metrics.averageConfidence !== null
                    ? ` Confianza media ${Math.round(metrics.averageConfidence * 100)} %.`
                    : ""}
                </p>
              </div>
              <span className="tag-soft">A4 = 440 Hz</span>
            </div>

            <WaveformTimeline
              peaks={audioAsset?.peaks}
              duration={timelineDuration}
              currentTime={playback.currentTime}
              fileName={audioAsset?.name || selectedAudio?.original_filename}
              hasAudio={Boolean(audioAsset)}
              demoFallback={false}
              showImport={false}
              importing={data.audioLoading}
              error={data.audioError}
              emptyLabel={
                data.audioLoading
                  ? "Descargando y decodificando el audio del backend…"
                  : "Sin muestras de forma de onda. El backend no expone peaks."
              }
              onSeek={playback.seek}
            />

            <PitchTrajectory
              segments={pitchSegments}
              duration={timelineDuration}
              currentTime={playback.currentTime}
              selectedId={selectedId}
              emptyMessage={f0EmptyMessage}
              onSeek={playback.seek}
              onSelect={setSelectedId}
            />

            <PianoRoll
              notes={notes}
              pitchRows={pitchRows}
              selectedId={selectedId}
              tool="select"
              totalDuration={timelineDuration}
              currentTime={playback.currentTime}
              readOnly
              emptyMessage={pianoEmptyMessage}
              onSelect={setSelectedId}
              onClearSelection={() => setSelectedId(null)}
              onSeek={playback.seek}
            />
          </div>

          {showTransport && (
            <TransportBar
              duration={timelineDuration}
              currentTime={playback.currentTime}
              isPlaying={playback.isPlaying}
              abMode="original"
              volume={playback.volume}
              exporting={false}
              showAb={false}
              showExport={false}
              fragmentLabel="Audio analizado"
              onTogglePlay={playback.toggle}
              onStop={playback.stop}
              onGoStart={() => playback.seek(0)}
              onGoEnd={() => playback.seek(timelineDuration)}
              onSeek={playback.seek}
              onVolume={playback.setVolume}
            />
          )}

          {analysis.status === ANALYSIS_STATUS.COMPLETED && (
            <KeyPanel
              keyInfo={keyInfo}
              keyScale={keyScale}
              onChange={setKeyScale}
            />
          )}

          <div className="analysis-results-grid">
            <div className="panel-card note-table-card">
              <div className="panel-heading">
                <div>
                  <h2>Notas detectadas</h2>
                  <p>Selecciona una nota para consultar sus valores exactos.</p>
                </div>
                <span className="tag-soft">{notes.length} notas</span>
              </div>
              <div className="table-scroll">
                <table className="note-table analysis-note-table">
                  <thead>
                    <tr>
                      <th scope="col">Nota</th>
                      <th scope="col">Inicio</th>
                      <th scope="col">Fin</th>
                      <th scope="col">Duración</th>
                      <th scope="col">Frecuencia</th>
                      <th scope="col">Desviación</th>
                      <th scope="col">Objetivo</th>
                      <th scope="col">Confianza</th>
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!notes.length ? (
                      <tr>
                        <td colSpan={9} className="analysis-table-empty">
                          {pianoEmptyMessage}
                        </td>
                      </tr>
                    ) : notes.map((note) => {
                      const hasCents = Number.isFinite(note.cents);
                      const tone = centsTone(note.cents);
                      const inTune = hasCents && Math.abs(note.cents) <= 20;
                      const suggestion = suggestions[String(note.id)];
                      return (
                        <tr
                          key={note.id}
                          className={String(selectedId) === String(note.id) ? "is-selected" : ""}
                          tabIndex={0}
                          onClick={() => setSelectedId(note.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedId(note.id);
                            }
                          }}
                          aria-selected={String(selectedId) === String(note.id)}
                        >
                          <td>
                            <strong>{noteNameToSolfeo(note.pitch)}</strong>{" "}
                            <span className="muted mono">{note.pitch}</span>
                          </td>
                          <td className="mono">{formatTimePrecise(note.start)}</td>
                          <td className="mono">{formatTimePrecise(note.end)}</td>
                          <td className="mono">{note.duration.toFixed(2)} s</td>
                          <td className="mono">
                            {Number.isFinite(note.frequencyHz) ? formatFrequency(note.frequencyHz) : "—"}
                          </td>
                          <td className={`mono cents-tone tone-${tone}`}>
                            {hasCents ? `${formatCents(note.cents)} cents` : "—"}
                          </td>
                          <td className="mono">
                            {suggestion
                              ? (
                                <span title={suggestion.inScale ? "En la escala" : "Fuera de la escala usada"}>
                                  {noteNameToSolfeo(suggestion.targetNote)}
                                  {Number.isFinite(suggestion.shiftCents) && Math.abs(suggestion.shiftCents) >= 0.5
                                    ? ` (${formatCents(suggestion.shiftCents)} c)`
                                    : ""}
                                  {!suggestion.inScale && <span className="text-warning"> *</span>}
                                </span>
                              )
                              : "—"}
                          </td>
                          <td className="mono">
                            {Number.isFinite(note.confidence) ? `${Math.round(note.confidence * 100)} %` : "—"}
                          </td>
                          <td>
                            {!hasCents ? (
                              <span className="mini-status is-muted">Sin dato</span>
                            ) : (
                              <span className={`mini-status ${inTune ? "is-ok" : "is-attention"}`}>
                                {inTune ? <CheckCircle2 size={12} /> : <Activity size={12} />}
                                {Math.abs(note.cents) <= 10 ? "Afinada" : inTune ? "Aceptable" : "Revisar"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="analysis-note-panel">
              <NoteInspector
                note={selectedNote}
                pitchRows={pitchRows}
                totalDuration={timelineDuration}
                readOnly
                onClose={() => setSelectedId(null)}
              />
            </div>
          </div>

          <div className="panel-card analysis-method-card">
            <div className="analysis-method-icon"><Activity size={17} /></div>
            <div>
              <strong>Alcance real de los datos</strong>
              <p>
                La forma de onda se calcula localmente a partir del audio descargado del backend.
                La trayectoria F0 dibuja una línea plana por cada segmento porque la API entrega una
                frecuencia mediana por nota, no una curva por frame. No se interpolan valores ausentes.
                Los análisis hechos en otro navegador se recuperan desde tu progreso
                (<code>/users/me/progress</code>). La curva F0 continua requiere el endpoint G2,
                documentado en <code> docs/sprint-3-backend-requirements.md</code>.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

const SOLFEO_TONIC = (name) => noteNameToSolfeo(name);

function KeyPanel({ keyInfo, keyScale, onChange }) {
  const data = keyInfo.data;
  const scaleSet = new Set(data?.used?.scale || []);
  const maxWeight = Math.max(0.0001, ...(data?.histogram || []).map((item) => item.weight));
  return (
    <div className="panel-card key-panel">
      <div className="panel-heading">
        <div>
          <h2>Tonalidad y notas objetivo</h2>
          <p>
            {data?.detected
              ? `Detectada: ${data.detected.label} (${Math.round((data.detected.confidence || 0) * 100)} %)`
              : keyInfo.status === "loading" ? "Consultando tonalidad…" : "Tonalidad no concluyente."}
            {data?.alternatives?.length ? ` · también podría ser ${data.alternatives.slice(0, 2).map((item) => item.label).join(" o ")}` : ""}
          </p>
        </div>
        <div className="key-panel-controls">
          <select
            className="plain-input"
            value={keyScale.scale}
            onChange={(event) => onChange({ ...keyScale, scale: event.target.value })}
            aria-label="Escala para las notas objetivo"
          >
            <option value="detected">Tonalidad detectada</option>
            <option value="chromatic">Cromática</option>
            <option value="custom">Elegir tonalidad</option>
          </select>
          {keyScale.scale === "custom" && (
            <>
              <select className="plain-input" value={keyScale.tonic} onChange={(event) => onChange({ ...keyScale, tonic: event.target.value })} aria-label="Tónica">
                {TONICS.map((tonic) => <option key={tonic} value={tonic}>{SOLFEO_TONIC(tonic)}</option>)}
              </select>
              <select className="plain-input" value={keyScale.mode} onChange={(event) => onChange({ ...keyScale, mode: event.target.value })} aria-label="Modo">
                <option value="major">Mayor</option>
                <option value="minor">Menor</option>
              </select>
            </>
          )}
        </div>
      </div>
      {keyInfo.status === "error" && <div className="form-error" role="alert">{keyInfo.error}</div>}
      {data?.histogram?.length > 0 && (
        <div className="key-histogram" role="img" aria-label="Tiempo cantado en cada clase de altura">
          {data.histogram.map((item) => (
            <div key={item.pitchClass} className={`key-bar ${scaleSet.has(item.pitchClass) ? "in-scale" : ""}`}>
              <span className="key-bar-fill" style={{ height: `${Math.max(2, (item.weight / maxWeight) * 100)}%` }} />
              <span className="key-bar-label">{SOLFEO_TONIC(item.pitchClass)}</span>
              <span className="key-bar-value mono">{Math.round(item.weight * 100)}%</span>
            </div>
          ))}
        </div>
      )}
      <p className="field-hint">
        {data?.used
          ? `Barras resaltadas: notas de ${data.used.label}. La columna «Objetivo» muestra a qué nota llevaría la corrección.`
          : "Escala cromática: cada nota va a su semitono más cercano."}
      </p>
    </div>
  );
}

function Metric({ label, value, suffix, note, icon: Icon, tone, small = false }) {
  return (
    <div className={`metric-card ${tone ? `score-tone-${tone}` : ""} ${small ? "metric-small" : ""}`}>
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon"><Icon size={16} /></span>
      </div>
      <div className="metric-value">{value} {suffix && <small>{suffix}</small>}</div>
      <p>{note}</p>
    </div>
  );
}

function buildMetrics(notes, duration) {
  const centsValues = notes
    .map((note) => note.cents)
    .filter((value) => Number.isFinite(value));
  const frequencies = notes
    .map((note) => note.frequencyHz)
    .filter((value) => Number.isFinite(value) && value > 0);
  const confidences = notes
    .map((note) => note.confidence)
    .filter((value) => Number.isFinite(value));

  return {
    centsCount: centsValues.length,
    frequencyCount: frequencies.length,
    cleanNotes: centsValues.filter((value) => Math.abs(value) <= 10).length,
    averageCents: centsValues.length
      ? centsValues.reduce((sum, value) => sum + Math.abs(value), 0) / centsValues.length
      : null,
    averageFrequency: frequencies.length
      ? frequencies.reduce((sum, value) => sum + value, 0) / frequencies.length
      : null,
    averageConfidence: confidences.length
      ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
      : null,
    duration
  };
}
