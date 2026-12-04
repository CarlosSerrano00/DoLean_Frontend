import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projectRepository, ProjectsContext } from "../../entities/project";
import { sessionRepository, SessionContext } from "../../entities/user";
import { renewAuthenticatedSession } from "../../features/authentication";
import { getApiHealth } from "../../shared/api/systemApi";

export function AppStateProvider({ children }) {
  const [session, setSession] = useState(() => sessionRepository.get());
  const [sessionNotice, setSessionNotice] = useState("");
  const [projects, setProjects] = useState(() => projectRepository.getAll());
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState("");

  // Plan gratuito: el servidor duerme. Un GET /health en segundo plano lo despierta
  // mientras el usuario escribe sus credenciales o abre un proyecto.
  useEffect(() => {
    getApiHealth().catch(() => {});
  }, []);

  useEffect(() => {
    if (session) sessionRepository.save(session);
    else sessionRepository.clear();
  }, [session]);

  useEffect(() => {
    if (!session) projectRepository.saveAll(projects);
  }, [projects, session]);

  // El token cambia al renovarse o al completar el perfil: se lee desde una ref para
  // no volver a descargar (ni vaciar) la lista de proyectos en cada renovación.
  const accessTokenRef = useRef(session?.accessToken || "");
  accessTokenRef.current = session?.accessToken || "";
  const isAuthenticated = Boolean(session);

  const refreshProjects = useCallback(async () => {
    if (!accessTokenRef.current) return;
    setProjectsLoading(true);
    setProjectsError("");
    try {
      const remoteProjects = await projectRepository.list(accessTokenRef.current);
      setProjects(remoteProjects);
    } catch (error) {
      setProjects([]);
      setProjectsError(error.message || "No fue posible consultar los proyectos.");
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      setProjects([]);
      refreshProjects();
    } else {
      setProjects(projectRepository.getAll());
      setProjectsLoading(false);
      setProjectsError("");
    }
  }, [isAuthenticated, refreshProjects]);

  useEffect(() => {
    if (!session) return undefined;

    let active = true;
    const refreshDelay = Math.max(0, session.expiresAt - Date.now() - 60_000);
    const timer = window.setTimeout(async () => {
      try {
        const renewedSession = await renewAuthenticatedSession(session);
        if (active) {
          setSession(current => current?.refreshToken === session.refreshToken ? renewedSession : current);
        }
      } catch (error) {
        console.error("No se pudo renovar la sesión.", error);
        if (active) {
          setSessionNotice("Tu sesión expiró o no pudo renovarse. Inicia sesión nuevamente.");
          setSession(null);
        }
      }
    }, refreshDelay);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [session]);

  const clearSession = useCallback(() => setSession(null), []);
  const setUser = useCallback(
    user => setSession(current => current ? { ...current, user } : current),
    []
  );
  const user = session?.user || null;
  const sessionState = useMemo(
    () => ({ session, user, setSession, setUser, clearSession, sessionNotice, setSessionNotice }),
    [session, user, setUser, clearSession, sessionNotice]
  );
  const projectState = useMemo(
    () => ({ projects, setProjects, projectsLoading, projectsError, refreshProjects }),
    [projects, projectsLoading, projectsError, refreshProjects]
  );
  return (
    <SessionContext.Provider value={sessionState}>
      <ProjectsContext.Provider value={projectState}>{children}</ProjectsContext.Provider>
    </SessionContext.Provider>
  );
}
