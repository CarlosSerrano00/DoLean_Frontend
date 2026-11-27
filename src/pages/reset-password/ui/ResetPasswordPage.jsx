import { useState } from "react";
import { ArrowLeft, KeyRound, Lock } from "lucide-react";
import { NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword, validatePasswordReset } from "../../../features/authentication";
import { AuthLayout } from "../../../widgets/auth-layout";
import { Spinner } from "../../../shared/ui";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(() => searchParams.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const tokenFromLink = Boolean(searchParams.get("token"));

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    const validationError = validatePasswordReset({ token, password, confirm });
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    setLoading(true);
    try {
      await resetPassword({ token, newPassword: password });
      navigate("/login", {
        replace: true,
        state: { message: "Tu contraseña se restableció. Inicia sesión con la nueva contraseña." }
      });
    } catch (requestError) {
      setError(requestError.message || "No fue posible restablecer la contraseña.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-kicker">NUEVA CONTRASEÑA</span>
        <h2>Restablecer contraseña</h2>
        <p>Crea una contraseña de 8 a 128 caracteres. Se cerrarán tus otras sesiones.</p>
      </div>

      <form className="form-stack" onSubmit={submit} aria-busy={loading}>
        {!tokenFromLink && (
          <label className="field">
            <span className="field-label">Token de recuperación</span>
            <span className="input-wrap">
              <KeyRound size={16} aria-hidden="true" />
              <input value={token} onChange={(event) => setToken(event.target.value)} placeholder="Pega el token del correo" required />
            </span>
          </label>
        )}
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

        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-wide auth-submit" type="submit" disabled={loading}>
          {loading ? <><Spinner label="Guardando" /> Guardando…</> : "Guardar contraseña"}
        </button>
      </form>

      <div className="auth-switch">
        <NavLink to="/login"><ArrowLeft size={13} /> Volver a iniciar sesión</NavLink>
      </div>
    </AuthLayout>
  );
}
