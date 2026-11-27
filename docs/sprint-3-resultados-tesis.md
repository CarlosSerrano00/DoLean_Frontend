# Sprint 3. Visualización del análisis (texto base para la tesis)

Material de apoyo para completar la sección **RESULTADOS** de `Tesis_Frontend_CarlosSerrano1.1.docx`, redactado en tiempo presente y pretérito perfecto conforme a los *Acuerdos internos TSDS*.

---

## Sprint 3. Visualización del análisis

El Sprint 3 tiene como objetivo recuperar los resultados reales del análisis DSP desde el backend y presentarlos mediante la forma de onda, la trayectoria de frecuencia fundamental ($F_0$) y el editor tipo piano-roll con selección individual de notas. El trabajo corresponde al Sprint Backlog `SB-03` y a las historias de usuario `HU-006` (Visualizar análisis) y `HU-007` (Editor tipo piano-roll), con una estimación inicial de 36 H.

### Recuperación del análisis y manejo de estados

Se implementa la capa de acceso y transformación de análisis en `src/entities/analysis` y el hook de coordinación en `src/features/analyze-audio/model/useAnalysis.js`. Al pulsar **Analizar audio** en la vista de análisis (`AnalysisPage`) o en el editor (`EditorPage`), el frontend solicita el trabajo asíncrono mediante `POST /api/v1/audio-files/{audio_file_id}/analyses` y conserva `analysis_id` y `job_id` en `localStorage` asociados al archivo de audio.

Posteriormente, ejecuta un esquema de *polling* con espera progresiva y límite temporal de 5 minutos sobre `GET /api/v1/jobs/{job_id}` hasta obtener un estado terminal (`completed` o `failed`). Cuando el trabajo finaliza, consulta `GET /api/v1/analyses/{analysis_id}` y mapea las notas detectadas; si el arreglo `notes` no viene incluido en la respuesta, consulta de forma paginada el respaldo `GET /api/v1/analyses/{analysis_id}/notes`.

La interfaz distingue explícitamente los estados `idle`, `loading`, `starting`, `pending`, `processing`, `completed`, `empty` (análisis completado sin notas detectadas), `failed`, `error`, `invalid`, `timeout`, `cancelled` y `conflict` (`HTTP 409`). Asimismo, cuando los proyectos pertenecen al servicio real, el editor inicia sin notas demostrativas y conserva las ediciones locales únicamente si corresponden al mismo `analysis_id` de origen.

### Visualización de forma de onda, trayectoria $F_0$ y piano-roll

Con el archivo descargado desde `GET /api/v1/audio-files/{audio_file_id}/download` y decodificado con Web Audio API, `WaveformTimeline` dibuja los picos reales de amplitud alineados en el tiempo. Debajo de la forma de onda, `PitchTrajectory` representa en `Canvas API` la frecuencia fundamental ($F_0$) sobre una escala logarítmica en Hz con marcadores de octava, cursor temporal sincronizado con la reproducción, lectura interactiva bajo el puntero y selección de segmentos al hacer clic (disponible tanto en `AnalysisPage` como de forma opcional en `EditorPage`).

Las notas detectadas se despliegan en `PianoRoll` según su altura tonal (`note_name` / `detected_midi`), su posición temporal (`start_time`) y una longitud proporcional a su duración (`end_time - start_time`). El rango vertical de filas se adapta dinámicamente al registro de notas del análisis. Al seleccionar una nota en el piano-roll, en la trayectoria $F_0$ o en la tabla de resultados, el bloque se resalta visualmente y actualiza el panel `NoteInspector` con sus valores reales de frecuencia, desviación en cents, duración y confianza.

**Tabla 3.5. Endpoints del backend consumidos durante el Sprint 3**

| Operación | Método y endpoint | Uso en el frontend |
|---|---|---|
| Inicio de análisis | `POST /api/v1/audio-files/{audio_file_id}/analyses` | Encola el análisis DSP asíncrono para el audio seleccionado. |
| Consulta de trabajo | `GET /api/v1/jobs/{job_id}` | Verifica el progreso del procesamiento (`pending`, `processing`, `completed`, `failed`). |
| Consulta de análisis | `GET /api/v1/analyses/{analysis_id}` | Recupera metadatos, duración, frecuencia de muestreo y segmentos de notas. |
| Respaldo de notas | `GET /api/v1/analyses/{analysis_id}/notes` | Obtiene de forma paginada las notas cuando no vienen embebidas en el análisis. |

### Limitaciones conocidas respecto al backend

El alcance actual mantiene explícitas dos brechas documentadas en `docs/sprint-3-backend-requirements.md` sin simular datos inexistentes:

1. **G1 (Listado de análisis por audio)**: el backend no expone `GET /api/v1/audio-files/{audio_file_id}/analyses`; por ello, la recuperación entre navegadores o la resolución automática de un `409` sin referencia local dependen de la caché en `localStorage`.
2. **G2 (Curva $F_0$ por frame)**: el backend entrega una frecuencia mediana por segmento (`frequency_hz`) y no una serie temporal frame a frame; por ello, `PitchTrajectory` dibuja líneas planas por segmento sin interpolar huecos ni simular deriva interna.

### Resultados y verificación del Sprint 3

Como resultado, la plataforma visualiza de extremo a extremo la forma de onda, la trayectoria de frecuencia fundamental y el piano-roll interactivo con datos reales provenientes del backend, manteniendo consistencia temporal y selección individual de notas. Las pruebas automatizadas ejecutadas con `npm test` validan el mapeo y rechazo de datos malformados, el almacenamiento por audio, los cálculos logarítmicos de trayectoria $F_0$, la selección por tiempo, el *polling* con paginación y reintentos, y la separación entre proyectos reales y de demostración.

**Tabla 3.6. Pruebas automatizadas relacionadas con el Sprint 3**

| Área | Prueba automatizada | Resultado |
|---|---|---|
| API y mapeo de análisis | Consumo de `/analyses/{id}/notes`, ordenamiento por `segment_index`, conteo de segmentos inválidos y manejo de análisis vacíos o malformados. | Aprobada |
| Persistencia de referencias | Almacenamiento de `analysisId` y `jobId` por `audioFileId` sin fuga entre archivos distintos. | Aprobada |
| Trayectoria $F_0$ | Construcción de segmentos reales, rango logarítmico, mapeo frecuencia-píxel, búsqueda temporal y preservación de cents opcionales. | Aprobada |
| Polling y resiliencia | Transición de estados (`pending`, `processing`, `completed`, `failed`), paginación de notas, reintentos transitorios, timeout de 5 min y manejo de `409`/`422`. | Aprobada |
| Editor y visualizador | Inicio limpio sin notas demo en proyectos reales y distinción entre frecuencia medida del backend y estimada por MIDI. | Aprobada |

---

## Matriz de verificación sugerida para evidencias (Compatibilidad y Aceptación — TSDS)

> Los acuerdos internos TSDS indican que las pruebas de compatibilidad y de aceptación corresponden al componente frontend y deben quedar evidenciadas junto con capturas del sistema desplegado (`https://dolean-api.onrender.com`).

| Tipo de prueba | Escenario a evidenciar | Criterio de aceptación cubierto |
|---|---|---|
| Aceptación (`HU-006`) | Subir o seleccionar un audio real, pulsar **Analizar audio**, observar estados `En cola` / `Procesando` y verificar forma de onda + trayectoria $F_0$. | Carga, error/conflicto y visualización alineada con datos reales del backend. |
| Aceptación (`HU-007`) | Seleccionar notas desde `PianoRoll`, `PitchTrajectory` y tabla de notas; verificar resalte visual y actualización de `NoteInspector`. | Representación por altura/duración, selección individual y actualización reactiva. |
| Compatibilidad | Ejecutar la vista `/app/analysis/:projectId` en al menos dos navegadores modernos (p. ej. Chrome/Edge y Firefox) y en ancho escritorio (`≥1280px`) y móvil (`≤760px`). | Canvas, piano-roll y tabla accesibles sin desbordamiento ni pérdida de controles. |

---

## Actualización sugerida para la Tabla 16 (Product Backlog)

| ID-HU | Descripción | Iteración | Estado sugerido |
|---|---|---|---|
| HU-006 | Visualizar análisis | 3 | Completada (con brechas G1/G2 documentadas en backend) |
| HU-007 | Editor tipo piano-roll | 3 | Completada |
