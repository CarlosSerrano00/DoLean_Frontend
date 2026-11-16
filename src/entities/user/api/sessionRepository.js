import { readJSON, removeItem, writeJSON } from "../../../shared/lib/storage/jsonStorage";

const SESSION_KEY = "dolean_session";

export const sessionRepository = {
  get() {
    const legacyUser = window.localStorage.getItem("dolean_user");
    if (legacyUser) window.localStorage.removeItem("dolean_user");

    const session = readJSON(SESSION_KEY, null, window.sessionStorage);
    if (!session?.user || !session.accessToken || !session.refreshToken || !session.expiresAt) {
      return null;
    }

    return session;
  },
  save(session) {
    writeJSON(SESSION_KEY, session, window.sessionStorage);
  },
  clear() {
    removeItem(SESSION_KEY, window.sessionStorage);
  }
};
