import { useState } from "react";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { requestPasswordReset } from "../../../features/authentication";
import { AuthLayout } from "../../../widgets/auth-layout";
import { Spinner } from "../../../shared/ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    if (!EMAIL.test(email.trim())) {
      setError("Introduce un correo válido.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const response = await requestPasswordReset(email);
      const cleanEmail = email.trim().toLowerCase();
      setMessage(response?.message || "Si el correo existe, recibirás un código y un enlace para restablecer tu contraseña.");
      navigate(`/reset-password?email=${encodeURIComponent(cleanEmail)}`, {
        state: {
          email: cleanEmail,
          message: response?.message || "Si el correo existe, te enviamos un código de 6 dígitos (válido 30 minutos)."
        }
      });
    } catch (requestError) {
      setError(requestError.status === 429
        ? "Ya pediste un código hace poco. Espera un minuto antes de pedir otro."
        : requestError.message || "No fue posible solicitar la recuperación.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-kicker">RECUPERAR ACCESO</span>
        <h2>¿Olvidaste tu contraseña?</h2>
        <p>Te enviaremos un código de 6 dígitos y un enlace para crear una nueva. Por seguridad, la respuesta es la misma exista o no la cuenta.</p>
      </div>

      <form className="form-stack" onSubmit={submit} aria-busy={loading}>
        <label className="field">
          <span className="field-label">Correo electrónico</span>
          <span className="input-wrap">
            <Mail size={16} aria-hidden="true" />
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@correo.com"
              autoComplete="email"
              required
              aria-invalid={Boolean(error)}
            />
          </span>
        </label>

        {message && <div className="settings-note" role="status">{message}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-wide auth-submit" type="submit" disabled={loading}>
          {loading ? <><Spinner label="Enviando" /> Enviando…</> : <>Enviar código <Send size={15} /></>}
        </button>
      </form>

      <div className="auth-switch">
        <NavLink to="/reset-password">Ya tengo un código</NavLink> · <NavLink to="/login"><ArrowLeft size={13} /> Volver a iniciar sesión</NavLink>
      </div>
    </AuthLayout>
  );
}
