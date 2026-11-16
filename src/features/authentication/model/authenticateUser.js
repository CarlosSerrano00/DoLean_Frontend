import {
  loginAccount,
  logoutAccount,
  refreshAccountSession,
  registerAccount
} from "../api/authApi";
import { createAuthenticatedSession } from "./authentication";

export async function authenticateUser({ email, password, name }) {
  const tokens = await loginAccount({ email, password });
  assertTokenResponse(tokens);
  return createAuthenticatedSession({ email, name, tokens });
}

export async function registerAndAuthenticate({ name, email, password }) {
  const registeredUser = await registerAccount({ email, password });

  try {
    const tokens = await loginAccount({ email, password });
    assertTokenResponse(tokens);
    return createAuthenticatedSession({
      email,
      name,
      tokens,
      userId: registeredUser.id,
      role: registeredUser.role
    });
  } catch (error) {
    throw new Error(
      "La cuenta se creó, pero no fue posible iniciar sesión automáticamente. Intenta ingresar con tus credenciales.",
      { cause: error }
    );
  }
}

export async function renewAuthenticatedSession(session) {
  const tokens = await refreshAccountSession(session.refreshToken);
  assertTokenResponse(tokens);
  return createAuthenticatedSession({
    email: session.user.email,
    name: session.user.name,
    userId: session.user.id,
    role: session.user.role,
    tokens
  });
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
