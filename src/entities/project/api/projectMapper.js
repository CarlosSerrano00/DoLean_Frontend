export function mapProjectResponse(project) {
  const createdAt = new Date(project.created_at);
  return {
    id: project.id,
    name: project.name,
    description: project.description || "",
    date: Number.isNaN(createdAt.getTime())
      ? "Reciente"
      : createdAt.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }),
    files: 0,
    status: "En edición",
    duration: "00:00",
    source: "Sin archivo"
  };
}
