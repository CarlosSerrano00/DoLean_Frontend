import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Mail, MailCheck, RotateCw } from "lucide-react";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useSession } from "../../../entities/user";
import { AuthLayout } from "../../../widgets/auth-layout";
import {
  resendVerification,
  validateCode,
  verifyAndAuthenticate
} from "../../../features/authentication";
import { CodeInput, Spinner } from "../../../shared/ui";
import { useCountdown } from "../../../shared/lib/hooks/useCountdown";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_S = 60;

/**
 * Verificación de correo: por código de 6 dígitos (email + code) o por el enlace
 * del correo (/verify-email?token=…). Al verificar, el backend devuelve tokens y
 * la sesión queda iniciada.
 */
export function VerifyEmailPage() {
  const { setSession } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const linkToken = searchParams.get("token") || "";
  const [email, setEmail] = useState(() => location.state?.email || searchParams.get("email") || "");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(() => location.state?.message || "");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, startCooldown] = useCountdown(location.state?.justRegistered ? RESEND_COOLDOWN_S : 0);
  const autoSubmitted = useRef("");
  const tokenTried = useRef(false);
  const name = location.state?.name || "";

  async function verify(payload) {
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const session = await verifyAndAuthenticate({ ...payload, name });
      setSession(session);
      navigate("/app", { replace: true });
    } catch (requestError) {
      if (requestError.code === "email_already_verified") {
        navigate("/login", {
          replace: true,
          state: { message: "Tu correo ya estaba verificado. Inicia sesión.", email }
        });
        return;
      }
      setError(requestError.code === "invalid_code"
        ? "Código incorrecto o vencido. Revisa el correo o pide uno nuevo."
        : requestError.message || "No fue posible verificar el correo.");
    } finally {
      setLoading(false);
    }
  }

  // Enlace del correo: verificar automáticamente una vez.
  useEffect(() => {
    if (!linkToken || tokenTried.current) return;
    tokenTried.current = true;
    verify({ token: linkToken });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkToken]);

  // Al completar los 6 dígitos se envía solo.
  useEffect(() => {
    if (code.length !== 6 || !EMAIL.test(email.trim()) || autoSubmitted.current === code) return;
    autoSubmitted.current = code;
    verify({ email, code });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  function submit(event) {
    event.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setError("Introduce un correo válido.");
      return;
    }
    const codeError = validateCode(code);
    if (codeError) {
      setError(codeError);
      return;
    }
    autoSubmitted.current = code;
    verify({ email, code });
  }

  async function resend() {
    if (resending || cooldown > 0) return;
    if (!EMAIL.test(email.trim())) {
      setError("Escribe tu correo para reenviar el código.");
      return;
    }
    setError("");
    setResending(true);
    try {
      const response = await resendVerification(email);
      setNotice(response?.message || "Si la cuenta existe y no está verificada, te enviamos un código nuevo.");
      startCooldown(RESEND_COOLDOWN_S);
    } catch (requestError) {
      if (requestError.status === 429) startCooldown(requestError.retryAfter || RESEND_COOLDOWN_S);
      setError(requestError.message || "No fue posible reenviar el código.");
    } finally {
      setResending(false);
    }
  }

  if (linkToken && (loading || !error)) {
    return (
      <AuthLayout>
        <div className="auth-heading">
          <span className="auth-kicker">VERIFICANDO</span>
          <h2>Confirmando tu correo…</h2>
          <p><Spinner label="Verificando" /> Un momento, estamos validando el enlace.</p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-kicker">VERIFICA TU CORREO</span>
        <h2>Revisa tu bandeja</h2>
        <p>
          Te enviamos un código de 6 dígitos{email ? <> a <strong>{email}</strong></> : ""}. Escríbelo aquí o abre el enlace del correo.
        </p>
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
            />
          </span>
        </label>

        <CodeInput value={code} onChange={setCode} disabled={loading} autoFocus={Boolean(email)} />

        {notice && <div className="settings-note" role="status">{notice}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-wide auth-submit" type="submit" disabled={loading || code.length !== 6}>
          {loading ? <><Spinner label="Verificando" /> Verificando…</> : <>Verificar y entrar <ArrowRight size={16} /></>}
        </button>

        <button type="button" className="btn btn-ghost btn-wide" onClick={resend} disabled={resending || cooldown > 0}>
          {resending ? <Spinner label="Reenviando" /> : cooldown > 0 ? <MailCheck size={15} /> : <RotateCw size={15} />}
          {cooldown > 0 ? `Reenviar código en ${cooldown} s` : "Reenviar código"}
        </button>
      </form>

      <div className="auth-switch">
        <NavLink to="/login"><ArrowLeft size={13} /> Volver a iniciar sesión</NavLink>
      </div>
    </AuthLayout>
  );
}
