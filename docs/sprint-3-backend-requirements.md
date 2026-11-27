# Sprint 3 — Requisitos pendientes del backend

Este documento separa dos brechas del backend que limitan el alcance del
frontend de Sprint 3. Ninguna se simula en la interfaz: cuando faltan datos, la
vista muestra un estado vacío o una limitación explícita.

## Contexto implementado en el frontend

El frontend ya consume estos endpoints existentes:

1. `POST /api/v1/audio-files/{audio_file_id}/analyses`
2. `GET /api/v1/jobs/{job_id}`
3. `GET /api/v1/analyses/{analysis_id}`
4. `GET /api/v1/analyses/{analysis_id}/notes` (se usa cuando la respuesta del
   análisis no incluye la propiedad `notes`)

Si `GET /analyses/{analysis_id}` contiene `notes` como arreglo, ese arreglo es la
fuente de notas. Si la propiedad está ausente y el análisis está `completed`, el
frontend consulta el endpoint de notas. Un arreglo vacío explícito representa un
análisis sin notas; una propiedad ausente no se considera un arreglo vacío.

El mapper de la respuesta de notas admite una lista directa o un objeto con
`items` como formas de transporte; la forma exacta que devuelve el backend debe
confirmarse con una respuesta real. Una estructura distinta se muestra como
inválida y no como análisis vacío.

Las notas se mapean con `segment_index`, `note_name`, `detected_midi`,
`start_time`, `end_time`, `frequency_hz`, `deviation_cents` y `confidence`.
Los campos numéricos opcionales ausentes permanecen no disponibles. La forma de
onda se calcula localmente a partir del audio descargado. La trayectoria F0 usa
únicamente la frecuencia recibida por segmento; no se interpola ni se inventa
una curva continua.

---

## G1 — Listar análisis por archivo de audio

### Problema

`POST /audio-files/{audio_file_id}/analyses` devuelve `409` cuando ya existe un
análisis en estado `pending` o `processing`. Sin un endpoint de listado, el
frontend no puede descubrir el `analysis_id` de ese trabajo si:

- se borró `localStorage`;
- se abrió la aplicación en otro navegador o dispositivo;
- se perdió la referencia antes de guardarla;
- otro cliente inició el análisis.

El frontend mitiga el caso normal guardando `analysis_id` y `job_id` en
`localStorage` por `audio_file_id`. El `409` sin referencia local se muestra como
estado `conflict`, sin inventar un identificador.

### Endpoint recomendado

```http
GET /api/v1/audio-files/{audio_file_id}/analyses?limit=20&offset=0&status=all
Authorization: Bearer <token>
```

Parámetros opcionales:

- `limit`: 1–100, por defecto 20.
- `offset`: por defecto 0.
- `status`: `all`, `pending`, `processing`, `completed` o `failed`; por defecto
  `all`.

Comportamiento:

- Valida autenticación y propiedad del audio a través de su proyecto.
- Devuelve `404` si el audio no existe o no pertenece al usuario.
- Ordena por `created_at` descendente.
- Permite al frontend resolver un `409`: buscar el análisis activo y reanudar el
  polling en lugar de mostrar un conflicto irrecuperable.
- Permite recuperar el último análisis completado en otro navegador.

### Respuesta propuesta

```json
{
  "items": [
    {
      "id": "0c8d5d2e-8ecb-4a0b-9be8-8c43af4a2f10",
      "audio_file_id": "b4c32b37-f253-4c0c-9b8e-813fcad04b91",
      "status": "processing",
      "error_message": null,
      "duration_seconds": 12.4,
      "sample_rate": 44100,
      "notes_count": 0,
      "created_at": "2026-11-16T10:00:00Z",
      "updated_at": "2026-11-16T10:00:04Z"
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0
}
```

Campos mínimos necesarios:

- `id`
- `audio_file_id`
- `status`
- `error_message`
- `duration_seconds`
- `sample_rate`
- `created_at`
- `updated_at`

`notes_count` es opcional pero útil para distinguir un análisis completado con
notas de uno completado sin notas.

### Cambio esperado en el frontend

Cuando G1 exista:

1. Ante un `409` sin referencia local, consultar el listado.
2. Elegir el análisis `pending` o `processing` más reciente y reanudar el polling.
3. Si no hay uno activo, elegir el `completed` más reciente.
4. Sustituir progresivamente el `localStorage` como fuente de recuperación, sin
   eliminar la caché local.

### Criterios de aceptación

- Un usuario puede recuperar un análisis activo después de borrar `localStorage`.
- Un segundo navegador puede consultar el análisis completado del mismo audio.
- Un `409` de `POST` puede resolverse sin intervención manual cuando G1 devuelve
  un trabajo activo.
- El endpoint no expone análisis de audios de otros usuarios.

---

## G2 — Trayectoria F0 por frame

### Problema

La respuesta actual de análisis incluye notas con una única `frequency_hz` por
segmento. Esa frecuencia parece representar un valor mediano o representativo
del segmento, no una serie temporal.

Por eso el frontend dibuja una línea plana por nota en `PitchTrajectory`:

- no hay interpolación entre notas;
- los huecos entre segmentos no se rellenan;
- no se simula una curva continua;
- la interfaz indica “Datos reales · por segmento”.

Esto es suficiente para visualizar la afinación detectada por nota, pero no para
mostrar el contorno de F0 dentro de cada nota ni el comportamiento de las
transiciones.

### Endpoint recomendado

```http
GET /api/v1/analyses/{analysis_id}/pitch-track?start_time=0&end_time=12.5&hop_ms=20
Authorization: Bearer <token>
```

Parámetros opcionales:

- `start_time`: inicio en segundos, por defecto `0`.
- `end_time`: fin en segundos, por defecto el final del audio.
- `hop_ms`: separación entre frames en milisegundos, por defecto `20`.
- `min_confidence`: filtro opcional de confianza, entre `0` y `1`.

Comportamiento:

- Valida autenticación y propiedad del análisis.
- Devuelve `404` si el análisis no existe o no pertenece al usuario.
- Devuelve `409` o `422` si el análisis no está completado, según el estilo del
  backend.
- Devuelve `frequency_hz: null` en frames no sonoros; no debe rellenar huecos.
- El frontend no debe interpolar valores ausentes.
- Para audios de hasta 180 s, conviene limitar el número de frames o permitir
  ventanas temporales para evitar respuestas excesivamente grandes.

### Respuesta propuesta

```json
{
  "analysis_id": "0c8d5d2e-8ecb-4a0b-9be8-8c43af4a2f10",
  "audio_file_id": "b4c32b37-f253-4c0c-9b8e-813fcad04b91",
  "start_time": 0.0,
  "end_time": 12.5,
  "hop_seconds": 0.02,
  "sample_rate": 44100,
  "frames": [
    { "time": 0.0, "frequency_hz": null, "confidence": null },
    { "time": 0.02, "frequency_hz": 219.8, "confidence": 0.91 },
    { "time": 0.04, "frequency_hz": 220.4, "confidence": 0.94 }
  ]
}
```

Contrato mínimo:

- `hop_seconds`
- `start_time`
- `end_time`
- `frames[].time`
- `frames[].frequency_hz` (`null` si no hay voz)
- `frames[].confidence` (`null` si no aplica)

### Cambio esperado en el frontend

Cuando G2 exista:

1. Añadir `getAnalysisPitchTrack()` al API de la entidad `analysis`.
2. Cargar la curva al completar el análisis o al hacer zoom/ventana temporal.
3. Sustituir las líneas planas por una polilínea que se corte en valores
   `null`.
4. Mantener las notas y los segmentos como capa de contexto.
5. Conservar el fallback actual si G2 no está disponible.

### Criterios de aceptación

- La vista muestra la variación de F0 dentro de una nota.
- Los silencios y frame no sonoros aparecen como huecos, no como líneas
  interpoladas.
- La curva y las notas usan la misma escala temporal y el mismo rango logarítmico
  de frecuencia.
- La vista sigue funcionando con el contrato actual de segmentos si G2 falla.

---

## Brecha informativa adicional (no bloqueante)

El backend no expone los picos de la forma de onda. El frontend descarga el audio
con `GET /api/v1/audio-files/{audio_file_id}/download`, lo decodifica con Web
Audio API y calcula los picos localmente. Esto es correcto para Sprint 3, pero
implica descargar y decodificar el archivo completo. Un endpoint de forma de onda
precalculada podría añadirse en una iteración posterior si el rendimiento lo
requiere.
