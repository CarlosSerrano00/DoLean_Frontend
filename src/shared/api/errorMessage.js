export function getErrorMessage(payload, status) {
  if (typeof payload === "object" && payload !== null) {
    if (typeof payload.error?.message === "string") return payload.error.message;
    if (typeof payload.detail === "string") return payload.detail;
    if (typeof payload.message === "string") return payload.message;
  }

  if (status === 401) return "El correo o la contraseña son incorrectos.";
  if (status === 409) return "Ya existe una cuenta con ese correo.";
  if (status === 422) return "Revisa los datos ingresados e inténtalo nuevamente.";
  return `La solicitud falló con el estado ${status}.`;
}
