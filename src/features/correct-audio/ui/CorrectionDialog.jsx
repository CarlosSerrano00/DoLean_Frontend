import { useState } from "react";
import { Music2, SlidersHorizontal, Wand2 } from "lucide-react";
import { Modal } from "../../../shared/ui";
import {
  ENGINE_INFO,
  RETUNE_PRESETS,
  SCALE_OPTIONS,
  TONICS,
  estimateCorrectionSeconds,
  normalizeCorrectionSettings
} from "../model/correctionSettings.js";

const SOLFEO = { C: "Do", "C#": "Do#", D: "Re", "D#": "Re#", E: "Mi", F: "Fa", "F#": "Fa#", G: "Sol", "G#": "Sol#", A: "La", "A#": "La#", B: "Si" };

function Slider({ label, value, min, max, step, format, onChange, hint }) {
  return (
    <label className="field correction-slider">
      <span className="field-label">
        {label} <strong className="mono">{format(value)}</strong>
      </span>
      <span className="range-control">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} aria-label={label} />
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/**
 * Diálogo de corrección: modo automático (escala) o manual (notas editadas en el
 * piano roll), con intensidad, suavidad, velocidad de corrección, humanizar y motor.
 */
export function CorrectionDialog({
  initialSettings,
  engines,
  detectedKeyLabel,
  manualCount,
  editedCount,
  durationSeconds,
  onCancel,
  onSubmit
}) {
  const [settings, setSettings] = useState(() => normalizeCorrectionSettings(initialSettings));
  const [advanced, setAdvanced] = useState(Boolean(initialSettings?.engine));
  const set = (key) => (value) => setSettings((current) => ({ ...current, [key]: value }));

  const defaultEngine = engines?.default || "psola";
  const available = engines?.available || Object.keys(ENGINE_INFO);
  const effectiveEngine = settings.engine || defaultEngine;
  const preset = RETUNE_PRESETS.find((item) => item.id === settings.retunePreset) || RETUNE_PRESETS[0];
  const eta = estimateCorrectionSeconds(durationSeconds, effectiveEngine);
  const manualDisabled = manualCount === 0;

  function submit(event) {
    event.preventDefault();
    onSubmit(normalizeCorrectionSettings(settings));
  }

  return (
    <Modal
      title="Corregir afinación"
      description="El servidor genera una versión corregida nueva; el audio original no se modifica."
      onClose={onCancel}
      wide
    >
      <form className="form-stack correction-dialog" onSubmit={submit}>
        <div className="correction-modes" role="radiogroup" aria-label="Modo de corrección">
          <button
            type="button"
            role="radio"
            aria-checked={settings.mode === "auto"}
            className={`correction-mode ${settings.mode === "auto" ? "is-active" : ""}`}
            onClick={() => set("mode")("auto")}
          >
            <Wand2 size={16} />
            <strong>Automático</strong>
            <span>Lleva cada nota a la escala elegida.</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={settings.mode === "manual"}
            className={`correction-mode ${settings.mode === "manual" ? "is-active" : ""}`}
            onClick={() => !manualDisabled && set("mode")("manual")}
            disabled={manualDisabled}
          >
            <Music2 size={16} />
            <strong>Manual</strong>
            <span>
              {editedCount > 0
                ? `${editedCount} nota(s) editada(s) en el piano roll.`
                : "Sin ediciones: lleva cada nota a su semitono más cercano."}
            </span>
          </button>
        </div>

        {settings.mode === "auto" && (
          <div className="form-grid-2">
            <label className="field">
              <span className="field-label">Escala</span>
              <select className="plain-input" value={settings.scale} onChange={(event) => set("scale")(event.target.value)}>
                {SCALE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.id === "detected" && detectedKeyLabel ? `${option.label} (${detectedKeyLabel})` : option.label}
                  </option>
                ))}
              </select>
            </label>
            {settings.scale === "custom" ? (
              <div className="form-grid-2">
                <label className="field">
                  <span className="field-label">Tónica</span>
                  <select className="plain-input" value={settings.tonic} onChange={(event) => set("tonic")(event.target.value)}>
                    {TONICS.map((tonic) => <option key={tonic} value={tonic}>{SOLFEO[tonic]}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Modo</span>
                  <select className="plain-input" value={settings.keyMode} onChange={(event) => set("keyMode")(event.target.value)}>
                    <option value="major">Mayor</option>
                    <option value="minor">Menor</option>
                  </select>
                </label>
              </div>
            ) : (
              <Slider
                label="No tocar desvíos menores a"
                value={settings.minShiftCents}
                min={0}
                max={50}
                step={1}
                format={(value) => `${value} c`}
                onChange={set("minShiftCents")}
              />
            )}
          </div>
        )}

        <div className="form-grid-2">
          <Slider
            label="Intensidad"
            value={settings.strength}
            min={0}
            max={1}
            step={0.05}
            format={(value) => `${Math.round(value * 100)} %`}
            onChange={set("strength")}
            hint="Menos de 100 % conserva parte de la expresión."
          />
          <Slider
            label="Suavidad entre notas"
            value={settings.transitionMs}
            min={0}
            max={300}
            step={10}
            format={(value) => `${value} ms`}
            onChange={set("transitionMs")}
          />
          <label className="field">
            <span className="field-label">Velocidad de corrección</span>
            <select className="plain-input" value={settings.retunePreset} onChange={(event) => set("retunePreset")(event.target.value)}>
              {RETUNE_PRESETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}{item.value !== null ? ` · ${item.value} ms` : ""}
                </option>
              ))}
            </select>
            <span className="field-hint">{preset.hint}</span>
          </label>
          <Slider
            label="Humanizar"
            value={settings.humanize}
            min={0}
            max={1}
            step={0.05}
            format={(value) => `${Math.round(value * 100)} %`}
            onChange={set("humanize")}
            hint="Corrige menos los desvíos pequeños."
          />
        </div>

        <button type="button" className="text-button correction-advanced-toggle" onClick={() => setAdvanced((value) => !value)}>
          <SlidersHorizontal size={13} /> {advanced ? "Ocultar opciones avanzadas" : "Opciones avanzadas"}
        </button>
        {advanced && (
          <label className="field">
            <span className="field-label">Motor de corrección</span>
            <select className="plain-input" value={settings.engine} onChange={(event) => set("engine")(event.target.value)}>
              <option value="">Predeterminado del servidor ({ENGINE_INFO[defaultEngine]?.label || defaultEngine})</option>
              {Object.entries(ENGINE_INFO).map(([name, info]) => (
                <option key={name} value={name} disabled={!available.includes(name)}>
                  {info.label} — {available.includes(name) ? info.hint : "no disponible"}
                </option>
              ))}
            </select>
          </label>
        )}

        <p className="field-hint">
          Tiempo estimado: ~{eta} s con {ENGINE_INFO[effectiveEngine]?.label || effectiveEngine}. Puedes seguir editando mientras tanto.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary">
            <Wand2 size={15} /> Corregir
          </button>
        </div>
      </form>
    </Modal>
  );
}
