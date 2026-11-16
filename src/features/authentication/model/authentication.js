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
      name: name?.trim() || email.split("@")[0].replace(/[._-]/g, " "),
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
