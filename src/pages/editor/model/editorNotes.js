export function resolveEditorNotes({ isDemoProject, demoNotes = [], analysisNotes = [] }) {
  if (isDemoProject) return demoNotes;
  return Array.isArray(analysisNotes) ? analysisNotes : [];
}
