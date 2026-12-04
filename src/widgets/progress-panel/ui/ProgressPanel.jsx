import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Minus, RefreshCw, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getProgress, useSession } from "../../../entities/user";
import { scoreTone } from "../../../entities/analysis";

const TREND = {
  mejorando: { label: "Mejorando", icon: TrendingUp, tone: "great" },
  estable: { label: "Estable", icon: Minus, tone: "ok" },
  empeorando: { label: "Empeorando", icon: TrendingDown, tone: "poor" },
  sin_datos: { label: "Pocos datos", icon: Minus, tone: "unknown" }
};

const RANGES = [
  { days: 30, label: "30 días" },
  { days: 90, label: "90 días" },
  { days: 365, label: "1 año" }
];

const fmt = (value, digits = 0) => (Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—");

function formatWeek(dateText) {
  const date = new Date(`${dateText}T00:00:00`);
  return Number.isNaN(date.getTime()) ? dateText : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Progreso del usuario a partir de GET /users/me/progress. */
export function ProgressPanel() {
  const { session } = useSession();
  const navigate = useNavigate();
  const [days, setDays] = useState(90);
  const [state, setState] = useState({ loading: true, data: null, error: "" });

  const load = useCallback(async (signal) => {
    if (!session?.accessToken) return;
    setState((current) => ({ ...current, loading: true, error: "" }));
    try {
      const data = await getProgress(session.accessToken, { days, limit: 50, signal, timeoutMs: 70_000 });
      setState({ loading: false, data, error: "" });
    } catch (error) {
      if (error?.name === "AbortError") return;
      setState({ loading: false, data: null, error: error.message || "No se pudo consultar tu progreso." });
    }
  }, [session?.accessToken, days]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const summary = state.data?.summary;
  const weekly = state.data?.weekly || [];
  const items = state.data?.items || [];
  const trend = TREND[summary?.trend] || TREND.sin_datos;
  const TrendIcon = trend.icon;
  const maxScore = 100;

  return (
    <section className="section-block progress-panel">
      <div className="section-heading">
        <div>
          <span className="section-kicker">TU PROGRESO</span>
          <h2>Evolución de tu afinación</h2>
          <p>Puntuación de 0 a 100 de cada grabación analizada.</p>
        </div>
        <div className="progress-actions">
          <select className="plain-input" value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Periodo">
            {RANGES.map((range) => <option key={range.days} value={range.days}>{range.label}</option>)}
          </select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => load()} disabled={state.loading} aria-label="Actualizar progreso">
            <RefreshCw size={14} className={state.loading ? "analysis-spin" : ""} />
          </button>
        </div>
      </div>

      {state.error && <div className="form-error" role="alert">{state.error}</div>}
      {state.loading && !state.data && <p className="helper-text" role="status">Cargando progreso… (el servidor puede tardar en despertar)</p>}

      {summary && summary.recordings === 0 && (
        <p className="helper-text">Todavía no hay grabaciones analizadas en este periodo. Analiza una toma para ver tu progreso.</p>
      )}

      {summary && summary.recordings > 0 && (
        <>
          <div className="progress-summary">
            <div className={`progress-stat score-tone-${scoreTone(summary.average_score)}`}>
              <span>Promedio</span>
              <strong>{fmt(summary.average_score)}</strong>
              <small>{summary.recordings} grabación(es)</small>
            </div>
            <div className={`progress-stat score-tone-${scoreTone(summary.best_score)}`}>
              <span><Trophy size={12} /> Mejor</span>
              <strong>{fmt(summary.best_score)}</strong>
              <small>Última: {fmt(summary.latest_score)}</small>
            </div>
            <div className={`progress-stat score-tone-${trend.tone}`}>
              <span><TrendIcon size={12} /> Tendencia</span>
              <strong>{trend.label}</strong>
              <small>
                {Number.isFinite(Number(summary.improvement))
                  ? `${summary.improvement > 0 ? "+" : ""}${fmt(summary.improvement, 1)} desde la primera`
                  : "Se necesitan 3 grabaciones"}
              </small>
            </div>
            <div className="progress-stat">
              <span>Desvío medio</span>
              <strong>{fmt(summary.average_mean_abs_cents, 1)} <small>c</small></strong>
              <small>Menos es mejor</small>
            </div>
          </div>

          {weekly.length > 0 && (
            <div className="progress-weekly" role="img" aria-label="Puntuación promedio por semana">
              {weekly.map((week) => (
                <div key={week.week_start} className="progress-week" title={`${week.recordings} grabación(es) · mejor ${fmt(week.best_score)}`}>
                  <span className="progress-week-value mono">{fmt(week.average_score)}</span>
                  <span
                    className={`progress-week-bar score-tone-${scoreTone(week.average_score)}`}
                    style={{ height: `${Math.max(3, (Number(week.average_score) / maxScore) * 100)}%` }}
                  />
                  <span className="progress-week-label">{formatWeek(week.week_start)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="progress-items">
            {items.slice(0, 5).map((item) => (
              <button
                type="button"
                key={item.analysis_id}
                className="progress-item"
                onClick={() => navigate(`/app/analysis/${item.project_id}?audioFileId=${encodeURIComponent(item.audio_file_id)}`)}
              >
                <span className={`progress-item-score score-tone-${scoreTone(item.tuning_score)}`}>{fmt(item.tuning_score)}</span>
                <span className="progress-item-copy">
                  <strong>{item.audio_filename}</strong>
                  <small>
                    {item.project_name} · {item.score_label}
                    {Number.isFinite(Number(item.in_tune_ratio)) ? ` · ${Math.round(item.in_tune_ratio * 100)} % afinado` : ""}
                    {item.analyzed_at ? ` · ${new Date(item.analyzed_at).toLocaleDateString()}` : ""}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
