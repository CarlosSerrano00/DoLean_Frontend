import { KeyRound } from "lucide-react";

/** Campo para el código de 6 dígitos que envía el backend por correo. */
export function CodeInput({ value, onChange, disabled, autoFocus, label = "Código de 6 dígitos" }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap code-input">
        <KeyRound size={16} aria-hidden="true" />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="000000"
          disabled={disabled}
          autoFocus={autoFocus}
          aria-label={label}
          required
        />
      </span>
    </label>
  );
}
