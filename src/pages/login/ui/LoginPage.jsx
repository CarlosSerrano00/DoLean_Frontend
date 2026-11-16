import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useSession } from "../../../entities/user";
import { AuthLayout } from "../../../widgets/auth-layout";
import { authenticateUser, validateLoginCredentials } from "../../../features/authentication";
import { Spinner } from "../../../shared/ui";

export function LoginPage() {
  const { setSession, setSessionNotice } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    const validationError = validateLoginCredentials(email, password);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
    setSessionNotice("");
    setLoading(true);
    try {
      const session = await authenticateUser({ email, password });
      setSession(session);
      navigate(location.state?.from?.pathname || "/app", { replace: true });
    } catch (requestError) {
      setError(requestError.message || "No fue posible iniciar sesión. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-kicker">BIENVENIDO DE NUEVO</span>
        <h2>Iniciar sesión</h2>
        <p>Entra en tu espacio de trabajo para continuar afinando.</p>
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
              placeholder="nombre@correo.com"
              autoComplete="email"
              required
              aria-invalid={Boolean(error)}
            />
          </span>
        </label>

        <label className="field">
          <span className="field-label">Contraseña</span>
          <span className="input-wrap">
            <Lock size={16} aria-hidden="true" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Tu contraseña"
              autoComplete="current-password"
              required
              aria-invalid={Boolean(error)}
            />
            <button
              type="button"
              className="input-action"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </span>
        </label>

        <div className="form-meta">
          <span className="secure-note">Autenticación segura con el backend</span>
          <button
            type="button"
            className="text-button"
            onClick={() => setError("La recuperación de contraseña se habilitará en una siguiente etapa.")}
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>

        {location.state?.message && <div className="settings-note" role="status">{location.state.message}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-wide auth-submit" type="submit" disabled={loading}>
          {loading ? <><Spinner label="Iniciando sesión" /> Verificando…</> : <>Ingresar <ArrowRight size={16} /></>}
        </button>
      </form>

      <div className="auth-switch">
        ¿No tienes una cuenta? <NavLink to="/register">Crear cuenta</NavLink>
      </div>

      <div className="demo-hint">
        <Sparkles size={14} />
        <span>Ingresa con la cuenta registrada en DoLean.</span>
      </div>
    </AuthLayout>
  );
}
