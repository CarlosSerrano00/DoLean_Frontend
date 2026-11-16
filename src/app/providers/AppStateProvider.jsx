import { useCallback, useEffect, useMemo, useState } from "react";
import { projectRepository, ProjectsContext } from "../../entities/project";
import { sessionRepository, SessionContext } from "../../entities/user";
import { renewAuthenticatedSession } from "../../features/authentication";

export function AppStateProvider({ children }) {
  const [session, setSession] = useState(() => sessionRepository.get());
  const [sessionNotice, setSessionNotice] = useState("");
  const [projects, setProjects] = useState(() => projectRepository.getAll());
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState("");

  useEffect(() => {
    if (session) sessionRepository.save(session);
    else sessionRepository.clear();
  }, [session]);

  useEffect(() => {
    if (!session) projectRepository.saveAll(projects);
  }, [projects, session]);

  const refreshProjects = useCallback(async () => {
    if (!session) return;
    setProjectsLoading(true);
    setProjectsError("");
    try {
      const remoteProjects = await projectRepository.list(session.accessToken);
      setProjects(remoteProjects);
    } catch (error) {
      setProjects([]);
      setProjectsError(error.message || "No fue posible consultar los proyectos.");
    } finally {
      setProjectsLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      setProjects([]);
      refreshProjects();
    } else {
      setProjects(projectRepository.getAll());
      setProjectsLoading(false);
      setProjectsError("");
    }
  }, [session, refreshProjects]);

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
