import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, Check, Database, KeyRound, RefreshCw, Save, UserCircle, Waves, X } from "lucide-react";
import { changePassword, getProfile, updateProfile, useSession } from "../../../entities/user";
import { validatePasswordChange } from "../../../features/authentication";
import { API_BASE_URL } from "../../../shared/api/config";
import { getApiHealth, getApiReadiness } from "../../../shared/api/systemApi";
import { useToast } from "../../../shared/lib/hooks/useToast";
import { Spinner, Toast } from "../../../shared/ui";

const CHECK_LABELS = { postgresql: "PostgreSQL", redis: "Redis (cola)", minio: "Almacenamiento de audio", mailpit: "Correo" };

export function SettingsPage() {
  const { user, setUser, session, clearSession, setSessionNotice } = useSession();
  const navigate = useNavigate();
  const { toast, showToast, dismissToast } = useToast();

  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [displayName, setDisplayName] = useState(user?.name || "");
  const [bio, setBio] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [backend, setBackend] = useState({ loading: true, health: null, ready: null, error: "" });

  useEffect(() => {
    if (!session?.accessToken) return undefined;
    const controller = new AbortController();
    setProfileLoading(true);
    getProfile(session.accessToken, { signal: controller.signal })
      .then((data) => {
        setProfile(data);
        setDisplayName(data.display_name || user?.name || "");
        setBio(data.bio || "");
      })
      .catch((error) => {
        if (error?.name !== "AbortError") showToast(error.message, { title: "No se pudo cargar el perfil", tone: "error" });
      })
      .finally(() => setProfileLoading(false));
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken]);

  const checkBackend = useCallback(async () => {
    setBackend((current) => ({ ...current, loading: true, error: "" }));
    try {
      const [health, ready] = await Promise.all([getApiHealth(), getApiReadiness()]);
      setBackend({ loading: false, health, ready, error: "" });
    } catch (error) {
      setBackend({ loading: false, health: null, ready: null, error: error.message || "El backend no respondió." });
    }
  }, []);

  useEffect(() => { checkBackend(); }, [checkBackend]);

  async function submitProfile(event) {
    event.preventDefault();
    if (savingProfile) return;
    if (displayName.trim().length > 120) {
      showToast("El nombre no puede superar los 120 caracteres.", { title: "Nombre demasiado largo", tone: "warning" });
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await updateProfile(session.accessToken, { displayName, bio });
      setProfile(updated);
      setUser({ ...user, name: updated.display_name || user?.name, email: updated.email });
      showToast("Tu perfil se guardó en el backend.", { title: "Perfil guardado", tone: "success" });
    } catch (error) {
      showToast(error.message, { title: "No se pudo guardar", tone: "error" });
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    if (savingPassword) return;
    const validationError = validatePasswordChange(passwords);
    if (validationError) {
      setPasswordError(validationError);
      return;
    }
    setPasswordError("");
    setSavingPassword(true);
    try {
      await changePassword(session.accessToken, passwords);
      setSessionNotice("Contraseña actualizada. Por seguridad se cerraron tus sesiones: inicia sesión de nuevo.");
      clearSession();
      navigate("/login", { replace: true, state: { message: "Contraseña actualizada. Inicia sesión con la nueva contraseña." } });
    } catch (error) {
      setPasswordError(error.message || "No se pudo cambiar la contraseña.");
    } finally {
      setSavingPassword(false);
    }
  }

  const setPasswordField = (field) => (event) => setPasswords((current) => ({ ...current, [field]: event.target.value }));
  const checks = backend.ready?.checks || {};

  return (
    <section className="page-section narrow-section">
      <div className="page-title-row">
        <div>
          <span className="section-kicker">PREFERENCIAS</span>
          <h1>Configuración</h1>
          <p>Administra tu perfil, tu contraseña y consulta el estado del backend.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="settings-column">
          <div className="panel-card settings-card">
            <div className="panel-heading">
              <div>
                <h2>Perfil de usuario</h2>
                <p>Se consulta y guarda en el backend (<span className="mono">/users/me</span>).</p>
              </div>
              <UserCircle size={20} />
            </div>
            <form className="form-stack" onSubmit={submitProfile} aria-busy={profileLoading || savingProfile}>
              <label className="field">
                <span className="field-label">Nombre visible</span>
                <input className="plain-input" value={displayName} maxLength={120} onChange={(event) => setDisplayName(event.target.value)} disabled={profileLoading} />
              </label>
              <label className="field">
                <span className="field-label">Correo electrónico</span>
                <input className="plain-input" type="email" value={profile?.email || user?.email || ""} readOnly disabled />
              </label>
              <label className="field">
                <span className="field-label">Biografía</span>
                <textarea className="plain-input" rows={3} maxLength={5000} value={bio} onChange={(event) => setBio(event.target.value)} disabled={profileLoading} />
              </label>
              {profile && (
                <div className="settings-note">
                  Cuenta {profile.role} · creada el {new Date(profile.created_at).toLocaleDateString()}
                </div>
              )}
              <button className="btn btn-primary" type="submit" disabled={profileLoading || savingProfile}>
                {savingProfile ? <Spinner label="Guardando" /> : <Save size={15} />} Guardar perfil
              </button>
            </form>
          </div>

          <div className="panel-card settings-card">
            <div className="panel-heading">
              <div>
                <h2>Cambiar contraseña</h2>
                <p>Al cambiarla se cierran todas tus sesiones.</p>
              </div>
              <KeyRound size={19} />
            </div>
            <form className="form-stack" onSubmit={submitPassword} aria-busy={savingPassword}>
              <label className="field">
                <span className="field-label">Contraseña actual</span>
                <input className="plain-input" type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={setPasswordField("currentPassword")} required />
              </label>
              <label className="field">
                <span className="field-label">Nueva contraseña</span>
                <input className="plain-input" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={passwords.newPassword} onChange={setPasswordField("newPassword")} required />
              </label>
              <label className="field">
                <span className="field-label">Confirmar nueva contraseña</span>
                <input className="plain-input" type="password" autoComplete="new-password" value={passwords.confirm} onChange={setPasswordField("confirm")} required />
              </label>
              {passwordError && <div className="form-error" role="alert">{passwordError}</div>}
              <button className="btn btn-secondary" type="submit" disabled={savingPassword}>
                {savingPassword ? <Spinner label="Actualizando" /> : <KeyRound size={15} />} Actualizar contraseña
              </button>
            </form>
          </div>
        </div>

        <div className="settings-column">
          <div className="panel-card settings-card">
            <div className="panel-heading">
              <div>
                <h2>Estado del backend</h2>
                <p className="mono">{API_BASE_URL || "VITE_API_BASE_URL sin configurar"}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={checkBackend} disabled={backend.loading} aria-label="Volver a comprobar">
                <RefreshCw size={14} className={backend.loading ? "analysis-spin" : ""} />
              </button>
            </div>
            {backend.loading && <p className="muted">Comprobando… (si el servidor estaba dormido puede tardar hasta un minuto)</p>}
            {backend.error && <div className="form-error" role="alert">{backend.error}</div>}
            {!backend.loading && !backend.error && (
              <dl className="settings-list">
                <div>
                  <dt>API</dt>
                  <dd className={backend.health?.status === "ok" ? "text-success" : "text-warning"}>
                    <Activity size={13} /> {backend.health?.status === "ok" ? `En línea · v${backend.health.version}` : "Sin respuesta"}
                  </dd>
                </div>
                {Object.entries(checks).map(([name, value]) => (
                  <div key={name}>
                    <dt>{CHECK_LABELS[name] || name}</dt>
                    <dd className={value === "ok" ? "text-success" : "text-warning"}>
                      {value === "ok" ? <Check size={13} /> : <X size={13} />} {value === "ok" ? "Disponible" : "No disponible"}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="panel-card settings-card">
            <div className="panel-heading">
              <div>
                <h2>Motor de audio</h2>
                <p>Capacidades del navegador y del backend.</p>
              </div>
              <Waves size={19} />
            </div>
            <dl className="settings-list">
              <div><dt>Decodificación</dt><dd className="text-success"><Check size={13} /> Web Audio API</dd></div>
              <div><dt>Grabación</dt><dd className="text-success"><Check size={13} /> MediaRecorder</dd></div>
              <div><dt>Análisis de afinación</dt><dd className="text-success"><Check size={13} /> Backend (pYIN)</dd></div>
              <div><dt>Corrección de afinación</dt><dd className="text-success"><Check size={13} /> Backend · versiones WAV</dd></div>
            </dl>
          </div>

          <div className="panel-card settings-card">
            <div className="panel-heading">
              <div>
                <h2>Sesión y almacenamiento</h2>
                <p>Dónde vive cada dato.</p>
              </div>
              <Database size={19} />
            </div>
            <dl className="settings-list">
              <div><dt>Proyectos, audios y versiones</dt><dd>Backend</dd></div>
              <div><dt>Ediciones de notas sin aplicar</dt><dd className="mono">localStorage</dd></div>
              <div><dt>Tokens de autenticación</dt><dd className="mono">sessionStorage</dd></div>
              <div><dt>Referencia</dt><dd className="mono">A4 · 440 Hz</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <Toast {...(toast || {})} onClose={dismissToast} />
    </section>
  );
}
