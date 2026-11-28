# Sprint 4. Edición y corrección de notas (texto base para la tesis)

Material de apoyo para completar la sección **RESULTADOS** de `Tesis_Frontend_CarlosSerrano1.1.docx`, redactado conforme a los *Acuerdos internos TSDS*.

---

## Sprint 4. Edición y corrección de notas

El Sprint 4 tiene como objetivo habilitar la edición interactiva de notas sobre el piano-roll y el envío de las correcciones de afinación hacia el servicio de procesamiento del backend. El trabajo corresponde al Sprint Backlog `SB-04` y a las historias de usuario `HU-008` (Modificar afinación), `HU-009` (Ajustar notas), `HU-010` (Ajustar deriva de pitch) y `HU-011` (Dividir notas), con una estimación inicial de 45 H.

### Edición de afinación, tiempo, deriva y separación de notas

En `EditorPage`, `PianoRoll`, `NoteInspector` y `src/entities/note/model/noteOperations.js` se implementan las operaciones inmutables de edición respaldadas por historial de deshacer y rehacer (`Ctrl+Z` / `Ctrl+Shift+Z`, hasta 60 estados):

* **Afinación (`HU-008`)**: el usuario desplaza verticalmente las notas en el piano-roll, utiliza las teclas `↑` y `↓`, selecciona la nota/octava desde `NoteInspector`, ajusta la desviación fina en cents (`-50` a `+50`) o aplica **Centrar afinación** (`0` cents). Cada cambio marca la nota como editada y actualiza de forma sincronizada el piano-roll y el inspector.
* **Posición temporal y duración (`HU-009`)**: mediante las herramientas *Mover* (`m`) y *Redimensionar* (`r`), el arrastre horizontal, las teclas `←`/`→` y los controles numéricos del inspector, se actualizan de manera consistente `start`, `duration` y `end`, respetando los límites del archivo de audio.
* **Deriva de pitch (`HU-010`)**: `NoteInspector` incorpora el gráfico `DriftChart` y el control **Estabilización de deriva** (`0 %–100 %`), respaldado por `adjustNoteDrift`, para atenuar progresivamente la variación tonal dentro de la nota y reflejar el cambio sobre la curva visual cuando existen muestras de deriva.
* **División de notas (`HU-011`)**: mediante la herramienta *Dividir* (`s`) en el punto indicado por el puntero (`splitNoteAt`) o el botón **Dividir** del inspector (`splitNote`), una nota válida se separa en dos segmentos consecutivos recalculando sus tiempos de fin y dividiendo su curva de deriva. Si la nota es demasiado corta o el punto de corte está demasiado cerca del borde, se muestra un aviso informativo.

### Envío de parámetros de corrección al backend

Al pulsar **Aplicar corrección**, `buildCorrectionEdits` (`src/features/correct-audio/model/correctionEdits.js`) convierte las notas editadas del análisis en el arreglo `edits` aceptado por `POST /api/v1/audio-files/{audio_file_id}/corrections`, calculando `target_midi` con precisión decimal (`pitch + cents / 100`), respetando el límite máximo de 64 ediciones y filtrando superposiciones. Si el usuario no editó ninguna nota manualmente, la interfaz prepara la corrección automática al semitono más cercano.

El hook `useCorrection` realiza el seguimiento del trabajo mediante *polling* sobre `GET /api/v1/jobs/{job_id}` hasta completar o reportar error, actualiza la lista de versiones en `GET /api/v1/audio-files/{audio_file_id}/versions` y descarga el resultado procesado. Asimismo, antes de iniciar el trabajo, la interfaz informa explícitamente cuando existen ajustes locales de tiempo, división o deriva que todavía requieren ampliación del contrato del backend (`docs/sprint-4-backend-requirements.md`).

**Tabla 3.7. Endpoints del backend consumidos durante el Sprint 4**

| Operación | Método y endpoint | Uso en el frontend |
|---|---|---|
| Solicitud de corrección | `POST /api/v1/audio-files/{audio_file_id}/corrections` | Envía `analysis_id` y `edits` (`note_id`, `target_midi`) para generar el WAV corregido. |
| Seguimiento de corrección | `GET /api/v1/jobs/{job_id}` | Consulta el estado del procesamiento Celery (`pending`, `processing`, `completed`, `failed`). |

### Resultados y verificación del Sprint 4

La suite automatizada (`npm test`) verifica las operaciones de dominio sobre notas (inmutabilidad, actualización sincronizada de `end`, ajuste fino en `cents`, escalado y restauración de deriva en `adjustNoteDrift`, y división en `splitNote`/`splitNoteAt`) y la generación de cargas útiles para `POST /corrections` (envío de `target_midi` decimal, detección de ediciones locales, prevención de solapamientos y límite de 64 segmentos).

**Tabla 3.8. Pruebas automatizadas relacionadas con el Sprint 4**

| Área | Prueba automatizada | Resultado |
|---|---|---|
| Operaciones de notas | Actualización sincronizada de `end` y marcado de edición en `moveNote` y `setNotePitch`. | Aprobada |
| Deriva de pitch | Escalado proporcional de `drift` con `adjustNoteDrift` y restauración al `0 %`. | Aprobada |
| División de notas | División centrada y por punto exacto (`splitNote`, `splitNoteAt`) con validación de duración mínima. | Aprobada |
| Carga de corrección | Generación de `target_midi` decimal con `cents`, límite de 64 ediciones y rechazo de solapamientos. | Aprobada |
| Descarga segura | Validación de token de sesión, timeout por solicitud y propagación de cancelación en `downloadCorrectedVersion`. | Aprobada |
