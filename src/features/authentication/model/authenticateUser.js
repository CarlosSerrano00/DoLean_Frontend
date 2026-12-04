import {
  loginAccount,
  logoutAccount,
  refreshAccountSession,
  registerAccount,
  verifyEmail
} from "../api/authApi";
import { getProfile } from "../../../entities/user/api/profileApi.js";
import { createAuthenticatedSession } from "./authentication";

/**
 * Completa la sesión con GET /users/me (nombre, rol, verificación). Si el perfil
 * no responde, la sesión sigue siendo válida con los datos mínimos.
 */
async function withProfile(session) {
  try {
    const profile = await getProfile(session.accessToken);
    return applyProfile(session, profile);
  } catch {
    return session;
  }
}

export function applyProfile(session, profile) {
  if (!session || !profile || typeof profile !== "object") return session;
  return {
    ...session,
    user: {
      ...session.user,
      id: profile.id ?? session.user.id,
      email: profile.email || session.user.email,
      role: profile.role || session.user.role || "user",
      emailVerified: profile.email_verified ?? session.user.emailVerified,
      name: profile.display_name?.trim() || session.user.name,
      displayName: profile.display_name || "",
      bio: profile.bio || ""
    }
  };
}

export async function authenticateUser({ email, password, name }) {
  const tokens = await loginAccount({ email, password });
  assertTokenResponse(tokens);
  return withProfile(createAuthenticatedSession({ email, name, tokens }));
}

/**
 * Registro: el backend exige verificar el correo antes de iniciar sesión, así que
 * devuelve el resultado del registro y la UI lleva a la pantalla de verificación.
 */
export async function registerUser({ name, email, password }) {
  const registered = await registerAccount({ email, password, displayName: name });
  return {
    email: registered?.email || email.trim().toLowerCase(),
    verificationRequired: registered?.verification_required !== false,
    message: registered?.message || ""
  };
}

/** Verificación por código (email + code) o por enlace (token): devuelve la sesión iniciada. */
export async function verifyAndAuthenticate({ email, code, token, name }) {
  const tokens = await verifyEmail({ email, code, token });
  assertTokenResponse(tokens);
  return withProfile(createAuthenticatedSession({ email: email || "", name, tokens }));
}

export async function renewAuthenticatedSession(session) {
  const tokens = await refreshAccountSession(session.refreshToken);
  assertTokenResponse(tokens);
  const renewed = createAuthenticatedSession({
    email: session.user.email,
    name: session.user.name,
    userId: session.user.id,
    role: session.user.role,
    tokens
  });
  return {
    ...renewed,
    user: { ...session.user, ...renewed.user }
  };
}

export function closeAuthenticatedSession(refreshToken) {
  return logoutAccount(refreshToken);
}

function assertTokenResponse(tokens) {
  if (
    !tokens ||
    typeof tokens.access_token !== "string" ||
    typeof tokens.refresh_token !== "string" ||
    !Number.isFinite(tokens.expires_in) ||
    tokens.expires_in <= 0
  ) {
    throw new Error("El backend devolvió una respuesta de autenticación inválida.");
  }
}
