export function validateLoginCredentials(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1) {
    return "Introduce un correo válido y tu contraseña.";
  }

  return "";
}

export function createAuthenticatedSession({ email, name, tokens, userId, role }) {
  return {
    user: {
      id: userId,
      role,
      name: name?.trim() || String(email || "").split("@")[0].replace(/[._-]/g, " ") || "Usuario",
      email
    },
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000
  };
}

export function validateRegistration({ password, confirm, accepted }) {
  if (password.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (password.length > 128) return "La contraseña no puede superar los 128 caracteres.";
  if (password !== confirm) return "Las contraseñas no coinciden.";
  if (!accepted) return "Debes aceptar las condiciones para continuar.";

  return "";
}

export function validateRegistrationName(name) {
  return name.trim() ? "" : "Introduce tu nombre.";
}

/** Código de 6 dígitos que llega por correo (verificación y recuperación). */
export function normalizeCode(value) {
  return String(value || "").replace(/\D/g, "").slice(0, 6);
}

export function validateCode(value) {
  return /^\d{6}$/.test(String(value || "")) ? "" : "El código tiene 6 dígitos.";
}

/**
 * Reglas del backend: enlace con token de 32 a 512 caracteres, o correo + código
 * de 6 dígitos; contraseña de 8 a 128.
 */
export function validatePasswordReset({ token, email, code, password, confirm }) {
  const cleanToken = String(token || "").trim();
  if (cleanToken) {
    if (cleanToken.length < 32 || cleanToken.length > 512) {
      return "El enlace de recuperación no es válido. Solicita uno nuevo.";
    }
  } else {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim())) return "Introduce un correo válido.";
    const codeError = validateCode(code);
    if (codeError) return codeError;
  }
  if (password.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (password.length > 128) return "La contraseña no puede superar los 128 caracteres.";
  if (password !== confirm) return "Las contraseñas no coinciden.";
  return "";
}

/** PUT /users/me/password: misma regla de longitud y distinta de la actual. */
export function validatePasswordChange({ currentPassword, newPassword, confirm }) {
  if (!currentPassword) return "Introduce tu contraseña actual.";
  if (newPassword.length < 8) return "La nueva contraseña debe tener al menos 8 caracteres.";
  if (newPassword.length > 128) return "La nueva contraseña no puede superar los 128 caracteres.";
  if (newPassword === currentPassword) return "La nueva contraseña debe ser distinta de la actual.";
  if (newPassword !== confirm) return "Las contraseñas no coinciden.";
  return "";
}
