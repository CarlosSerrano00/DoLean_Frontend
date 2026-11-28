# Sprint 4 — Requisitos pendientes del backend

Este documento separa las brechas de contrato en `Tesis_DoLean` respecto a las
historias del Sprint 4 (`HU-008` a `HU-011`). El frontend implementa los controles
de edición y notifica explícitamente cuando una operación tiene efecto únicamente
local o parcial en el audio procesado.

## Contexto implementado actualmente

El backend ya expone y el frontend ya consume:

1. `POST /api/v1/audio-files/{audio_file_id}/corrections`
   con cuerpo `{ analysis_id, edits: [{ note_id, target_midi }], output_format: "wav" }`
   (`target_midi` admite decimales `float` entre `0` y `127`, máximo 64 ediciones
   y sin superposición entre los intervalos originales del análisis).
2. `GET /api/v1/jobs/{job_id}`
3. `GET /api/v1/audio-files/{audio_file_id}/versions`
4. `GET /api/v1/versions/{version_id}` y `GET /api/v1/versions/{version_id}/download`

Esto permite ejecutar completamente la **modificación de afinación (`HU-008`)** en
semitonos y ajuste fino decimal en cents sobre los segmentos detectados.

---

## G3 — Ajuste temporal y duración por segmento (`HU-009`)

### Brecha actual
`CorrectionEdit` solo recibe `note_id` y `target_midi`. En el backend,
`correct_segments` recorta el audio usando exclusivamente `note.start_time` y
`note.end_time` almacenados en PostgreSQL durante el análisis.

### Ampliación recomendada
Permitir campos opcionales `start_time` y `end_time` en `CorrectionEdit` (o un
endpoint `PATCH /api/v1/analyses/{analysis_id}/notes/{note_id}`) validando límites
contra la duración del audio y ausencia de solapamientos entre las ediciones
enviadas.

---

## G4 — Control de deriva de afinación (`HU-010`)

### Brecha actual
`correct_segments` aplica un desplazamiento uniforme (`librosa.effects.pitch_shift`
con `n_steps` constante por nota) y el análisis no entrega la trayectoria $F_0$ por
frame (`G2`). El control **Estabilización de deriva** (`0 %–100 %`) del inspector
actualiza el estado y la curva visual cuando existen puntos de deriva, pero el
backend todavía no recibe ni procesa un factor de suavizado de deriva intra-nota.

### Ampliación recomendada
Añadir `drift_reduction: float` (`0.0–1.0`, opcional) a `CorrectionEdit` para
atenúar variaciones de $F_0$ respecto a `target_midi` dentro del segmento (junto
con **G2** para poblar `drift` con datos reales del backend).

---

## G5 — División de notas persistente (`HU-011`)

### Brecha actual
Al dividir una nota en el piano-roll o en el inspector, la segunda mitad recibe un
identificador temporal local mientras el primer segmento conserva el UUID original.
El backend no expone un endpoint para dividir un `NoteSegment` en la base de
datos ni acepta segmentos divididos ad hoc en `POST /corrections`.

### Ampliación recomendada
Exponer `POST /api/v1/analyses/{analysis_id}/notes/{note_id}/split` con
`{ split_time: float }`, devolviendo ambos `NoteSegmentResponse` con sus nuevos
UUID y `segment_index` reordenados para que ambos puedan corregirse
independientemente.
