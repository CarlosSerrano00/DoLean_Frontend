import { useState } from "react";
import { ArrowRight, Lock, Mail, Sparkles, UserCircle } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { AuthLayout } from "../../../widgets/auth-layout";
import {
  registerUser,
  validateRegistration,
  validateRegistrationName
} from "../../../features/authentication";
import { Spinner } from "../../../shared/ui";

export function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    const validationError = validateRegistrationName(form.name) ||
      validateRegistration({ ...form, accepted });
    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await registerUser(form);
      navigate(`/verify-email?email=${encodeURIComponent(result.email)}`, {
        state: { email: result.email, name: form.name.trim(), message: result.message, justRegistered: true }
      });
    } catch (requestError) {
      if (requestError.code === "email_taken") {
        setError("Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.");
      } else {
        setError(requestError.message || "No fue posible crear la cuenta. Inténtalo nuevamente.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-kicker">EMPIEZA A CREAR</span>
        <h2>Crear cuenta</h2>
        <p>Crea tu cuenta para acceder a tu espacio de trabajo.</p>
      </div>

      <form className="form-stack" onSubmit={submit} aria-busy={loading}>
        <label className="field">
          <span className="field-label">Nombre completo</span>
          <span className="input-wrap">
            <UserCircle size={16} aria-hidden="true" />
            <input value={form.name} onChange={update("name")} placeholder="Tu nombre" autoComplete="name" required />
          </span>
        </label>

        <label className="field">
          <span className="field-label">Correo electrónico</span>
          <span className="input-wrap">
            <Mail size={16} aria-hidden="true" />
            <input type="email" value={form.email} onChange={update("email")} placeholder="nombre@correo.com" autoComplete="email" required />
          </span>
        </label>

        <div className="form-grid-2">
          <label className="field">
            <span className="field-label">Contraseña</span>
            <span className="input-wrap">
              <Lock size={16} aria-hidden="true" />
              <input type="password" value={form.password} onChange={update("password")} placeholder="Mínimo 8 caracteres" autoComplete="new-password" minLength={8} maxLength={128} required />
            </span>
          </label>
          <label className="field">
            <span className="field-label">Confirmar</span>
            <span className="input-wrap">
              <Lock size={16} aria-hidden="true" />
              <input type="password" value={form.confirm} onChange={update("confirm")} placeholder="Repite la contraseña" autoComplete="new-password" minLength={8} maxLength={128} required />
            </span>
          </label>
        </div>

        <label className="check-label terms-check">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          Acepto las condiciones de uso de este prototipo.
        </label>

        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-wide auth-submit" type="submit" disabled={loading}>
          {loading ? <><Spinner label="Creando cuenta" /> Creando cuenta…</> : <>Crear cuenta <ArrowRight size={16} /></>}
        </button>
      </form>

      <div className="auth-switch">
        ¿Ya tienes una cuenta? <NavLink to="/login">Inicia sesión</NavLink>
      </div>

      <div className="demo-hint">
        <Sparkles size={14} />
        Te enviaremos un código de 6 dígitos para verificar tu correo.
      </div>
    </AuthLayout>
  );
}
