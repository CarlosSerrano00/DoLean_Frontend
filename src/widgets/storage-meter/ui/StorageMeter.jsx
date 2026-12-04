import { useCallback, useEffect, useState } from "react";
import { HardDrive, RefreshCw } from "lucide-react";
import { getStorageUsage, useSession } from "../../../entities/user";
import { formatFileSize } from "../../../shared/lib/format";

/** Consulta GET /users/me/storage; `reload` sirve tras subir o borrar audios. */
export function useStorageUsage() {
  const { session } = useSession();
  const [state, setState] = useState({ loading: true, data: null, error: "" });

  const reload = useCallback(async (signal) => {
    if (!session?.accessToken) return;
    setState((current) => ({ ...current, loading: true, error: "" }));
    try {
      const data = await getStorageUsage(session.accessToken, { signal, timeoutMs: 70_000 });
      setState({ loading: false, data, error: "" });
    } catch (error) {
      if (error?.name === "AbortError") return;
      setState({ loading: false, data: null, error: error.message || "No se pudo consultar el espacio." });
    }
  }, [session?.accessToken]);

  useEffect(() => {
    const controller = new AbortController();
    reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  return { ...state, reload: () => reload() };
}

/** Barra de espacio usado sobre la cuota del usuario (300 MB). */
export function StorageMeter({ usage, compact = false }) {
  const { loading, data, error, reload } = usage;
  const percent = Math.max(0, Math.min(100, Number(data?.percent) || 0));
  const tone = percent >= 90 ? "danger" : percent >= 75 ? "warning" : "ok";

  return (
    <div className={`storage-meter ${compact ? "is-compact" : ""}`}>
      <div className="storage-meter-head">
        <span><HardDrive size={14} /> Espacio usado</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={reload} disabled={loading} aria-label="Actualizar espacio">
          <RefreshCw size={13} className={loading ? "analysis-spin" : ""} />
        </button>
      </div>
      {error && <p className="muted">{error}</p>}
      {data && (
        <>
          <div
            className={`storage-meter-bar tone-${tone}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            aria-label="Porcentaje de espacio usado"
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className="storage-meter-text">
            <strong>{formatFileSize(data.used_bytes)}</strong> de {formatFileSize(data.quota_bytes)} ({percent.toFixed(1)} %)
            {!compact && <> · {data.audio_files ?? 0} audio(s) · {data.versions ?? 0} versión(es) corregida(s)</>}
          </p>
          {percent >= 90 && (
            <p className="storage-meter-warn">Casi no te queda espacio: borra audios o proyectos que ya no uses.</p>
          )}
        </>
      )}
    </div>
  );
}
