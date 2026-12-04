import { useState } from "react";
import { ArrowLeft, CheckCircle2, Lock, Mail } from "lucide-react";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  normalizeCode,
  resetPassword,
  validateCode,
  validatePasswordReset,
  verifyResetCode
} from "../../../features/authentication";
import { AuthLayout } from "../../../widgets/auth-layout";
import { CodeInput, Spinner } from "../../../shared/ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Restablecer contraseña de dos formas:
 * - Enlace del correo: /reset-password?token=… → solo pide la nueva contraseña.
 * - Código: correo + código de 6 dígitos, validado con /auth/verify-reset-code
 *   (no lo consume) antes de habilitar la nueva contraseña.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";
  const byLink = Boolean(token);
  const [email, setEmail] = useState(() => location.state?.email || searchParams.get("email") || "");
  const [code, setCode] = useState("");
  const [codeValid, setCodeValid] = useState(false);
  const [checking, setChecking] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const notice = location.state?.message || "";

  async function checkCode() {
    if (checking) return;
    if (!EMAIL.test(email.trim())) {
      setError("Introduce un correo válido.");
      return;
    }
    const codeError = validateCode(code);
    if (codeError) {
      setError(codeError);
      return;
    }
    setError("");
    setChecking(true);
    try {
      const response = await verifyResetCode({ email, code });
      if (response && response.valid === false) {
        const invalid = new Error("Código incorrecto o vencido.");
        invalid.code = "invalid_code";
        throw invalid;
      }
      setCodeValid(true);
    } catch (requestError) {
      setCodeValid(false);
      setError(requestError.code === "invalid_code"
        ? "Código incorrecto o vencido. Pide uno nuevo si pasaron más de 30 minutos."
        : requestError.message || "No fue posible validar el código.");
    } finally {
      setChecking(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    if (!byLink && !codeValid) {
      await checkCode();
      return;
    }
    const validationError = validatePasswordReset(byLink
      ? { token, password, confirm }
      : { email, code, password, confirm });
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    setLoading(true);
    try {
      await resetPassword(byLink ? { token, newPassword: password } : { email, code, newPassword: password });
      navigate("/login", {
        replace: true,
        state: {
          email: byLink ? "" : email.trim().toLowerCase(),
          message: "Tu contraseña se restableció y se cerraron todas tus sesiones. Inicia sesión con la nueva contraseña."
        }
      });
    } catch (requestError) {
      if (requestError.code === "invalid_code") setCodeValid(false);
      setError(requestError.code === "invalid_code"
        ? "El código o el enlace ya no es válido. Solicita uno nuevo."
        : requestError.message || "No fue posible restablecer la contraseña.");
    } finally {
      setLoading(false);
    }
  }

  const showPasswordFields = byLink || codeValid;

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-kicker">NUEVA CONTRASEÑA</span>
        <h2>Restablecer contraseña</h2>
        <p>
          {byLink
            ? "Crea una contraseña de 8 a 128 caracteres. Se cerrarán todas tus sesiones."
            : "Escribe el código de 6 dígitos que te enviamos por correo y luego tu nueva contraseña."}
        </p>
      </div>

      <form className="form-stack" onSubmit={submit} aria-busy={loading || checking}>
        {!byLink && (
          <>
            <label className="field">
              <span className="field-label">Correo electrónico</span>
              <span className="input-wrap">
                <Mail size={16} aria-hidden="true" />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => { setEmail(event.target.value); setCodeValid(false); }}
                  placeholder="nombre@correo.com"
                  autoComplete="email"
                  required
                />
              </span>
            </label>
            <CodeInput
              value={code}
              onChange={(value) => { setCode(normalizeCode(value)); setCodeValid(false); }}
              disabled={loading}
              autoFocus={Boolean(email)}
            />
            {codeValid && (
              <div className="settings-note" role="status"><CheckCircle2 size={14} /> Código válido. Ahora elige tu nueva contraseña.</div>
            )}
          </>
        )}

        {showPasswordFields && (
          <>
            <label className="field">
              <span className="field-label">Nueva contraseña</span>
              <span className="input-wrap">
                <Lock size={16} aria-hidden="true" />
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required />
              </span>
            </label>
            <label className="field">
              <span className="field-label">Confirmar contraseña</span>
              <span className="input-wrap">
                <Lock size={16} aria-hidden="true" />
                <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" required />
              </span>
            </label>
          </>
        )}

        {notice && !codeValid && !error && <div className="settings-note" role="status">{notice}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-wide auth-submit" type="submit" disabled={loading || checking}>
          {loading || checking
            ? <><Spinner label="Procesando" /> {checking ? "Validando código…" : "Guardando…"}</>
            : showPasswordFields ? "Guardar contraseña" : "Validar código"}
        </button>
      </form>

      <div className="auth-switch">
        <NavLink to="/forgot-password">Pedir otro código</NavLink> · <NavLink to="/login"><ArrowLeft size={13} /> Volver a iniciar sesión</NavLink>
      </div>
    </AuthLayout>
  );
}
