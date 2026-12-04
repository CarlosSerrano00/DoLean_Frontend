# DoLean — prototipo frontend

Prototipo navegable de la interfaz web para análisis y corrección de afinación de audio monofónico.

## Requisitos

- Node.js 18 o superior
- npm

## Ejecutar en local

1. Descomprime el proyecto.
2. Abre una terminal dentro de la carpeta `dolean-frontend`.
3. Instala las dependencias:

   ```bash
   npm install
   ```

4. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

5. Abre la dirección local que muestra Vite (normalmente `http://localhost:5173`).

## Autenticación local

El inicio de sesión y el registro se conectan con el backend en `VITE_API_BASE_URL`. Para desarrollo local, copia `.env.example` a `.env.local` (o configura `.env`) y establece `VITE_API_BASE_URL=http://localhost:8000`. Usa `http://localhost:5173` para abrir Vite, ya que el backend permite ese origen en CORS. Reinicia Vite cuando cambies variables de entorno.

El backend requiere contraseñas de 8 a 128 caracteres. El nombre del registro se envía como `display_name` y se lee de `GET /users/me`. Los tokens de acceso y renovación se guardan en `sessionStorage`.

## Funciones conectadas al backend actual

Contrato completo en `Tesis_DoLean/docs/guia-clientes.md`.

| Área | Qué hace el frontend | Endpoints |
| --- | --- | --- |
| Registro y verificación | Tras registrarse va a `/verify-email` con el correo escrito; el código de 6 dígitos se envía solo al completarse. El enlace del correo (`/verify-email?token=…`) verifica automáticamente. Reenvío con espera de 60 s | `register`, `verify-email`, `resend-verification` |
| Inicio de sesión | 403 `email_not_verified` lleva a verificar; 429 `account_locked` muestra la espera de `Retry-After` y bloquea el botón; perfil real tras entrar | `login`, `GET /users/me` |
| Recuperar contraseña | Por código (correo + 6 dígitos, validado con `verify-reset-code`) o por enlace (`/reset-password?token=…`) | `forgot-password`, `verify-reset-code`, `reset-password` |
| Sesiones | Cerrar todas las sesiones desde Configuración | `logout-all` |
| Almacenamiento | Barra de espacio usado (300 MB) en Inicio y Configuración | `GET /users/me/storage` |
| Progreso | Promedio, mejor, tendencia, desvío medio, barras semanales y últimas grabaciones en Inicio | `GET /users/me/progress` |
| Análisis | Puntuación 0–100 con etiqueta, tiempo afinado (±20 c), desvío medio, tonalidad; notas en solfeo, color por desvío y línea de altura real (`detected_midi`) en el piano roll. Si el navegador no tiene el `analysis_id`, se recupera desde el progreso | `GET /analyses/{id}` |
| Tonalidad | Histograma de las 12 clases de altura, alternativas y nota objetivo por nota (escala detectada, cromática o elegida) | `GET /analyses/{id}/key` |
| Corrección | Diálogo con modo automático (escala) o manual (notas del piano roll), intensidad, suavidad, velocidad de corrección (natural, suave, media, efecto Auto-Tune), humanizar y motor avanzado (PSOLA predeterminado). `nothing_to_correct` se muestra como aviso positivo; `engine_unavailable` reintenta con el predeterminado. Cada versión queda rotulada con sus ajustes | `GET /corrections/engines`, `POST /audio-files/{id}/corrections`, `/versions` |
| Administración | Limpieza de mantenimiento visible solo con `role = admin` | `POST /admin/maintenance/cleanup` |

Al abrir la app se hace un `GET /health` en segundo plano para despertar el servidor (plan gratuito de Render: ~50–60 s la primera vez).

## Navegación incluida

- Inicio de sesión
- Registro de cuenta conectado al backend
- Dashboard
- Creación de proyectos
- Listado y búsqueda de proyectos
- Editor de audio con forma de onda del audio importado y piano-roll interactivo
- Selección y ajuste visual de notas
- División visual de notas
- Reproductor de audio real y comparación A/B visual
- Análisis de afinación real desde el backend, con polling del trabajo
- Visualización de forma de onda, trayectoria F0 por segmento, piano-roll y detalle por nota
- Configuración de perfil local

## Importante: alcance de esta versión

Este repositorio contiene el frontend. La autenticación, los proyectos, la
carga/descarga de audio y el análisis DSP se integran con el backend.

El flujo real de Sprint 3 funciona así:

1. El usuario selecciona un audio del proyecto en la vista de análisis.
2. Pulsa **Analizar audio**; el frontend llama a
   `POST /api/v1/audio-files/{audio_file_id}/analyses`.
3. El frontend guarda `analysis_id` y `job_id` en `localStorage`, asociados al
   `audio_file_id`, y consulta `GET /api/v1/jobs/{job_id}` hasta que termina.
4. Al completarse, consulta `GET /api/v1/analyses/{analysis_id}` y mapea las
   notas reales del backend.
5. El editor aplica esas notas para proyectos reales y conserva las notas de
   demostración solo en proyectos demo.

Las siguientes acciones siguen conservando una capa local:
- Las ediciones de notas sin aplicar en el editor se guardan en `localStorage`; para generar el audio corregido en el servidor se utiliza **Aplicar corrección**.
- La comparación A/B alterna entre el audio original (A) y la versión corregida generada por el backend (B), cuando existe una versión procesada.
- Exportar WAV descarga el audio corregido cuando está activa la vista B, o el audio original en la vista A.
- La trayectoria F0 muestra una línea plana por nota porque la API entrega una
  frecuencia mediana por segmento, no una curva por frame. No se interpolan
  valores ausentes.

La forma de onda se calcula localmente a partir del audio descargado del backend.
El análisis no inventa notas cuando la respuesta está vacía o es inválida: la
interfaz muestra estados de vacío, error, conflicto, tiempo de espera o datos no
válidos.

La importación admite WAV y MP3 de hasta 50 MB y 3 minutos. Los archivos se cargan al backend con progreso visible, y las tomas de micrófono se convierten a WAV antes de la carga. La reproducción usa el audio real y comunica errores de archivos no disponibles o no reproducibles.

## Análisis real (Sprint 3)

### Endpoints utilizados

- `POST /api/v1/audio-files/{audio_file_id}/analyses`
- `GET /api/v1/jobs/{job_id}`
- `GET /api/v1/analyses/{analysis_id}`
- `GET /api/v1/analyses/{analysis_id}/notes` (contrato disponible; la vista
  principal usa las notas incluidas en la respuesta del análisis)
- `GET /api/v1/projects/{project_id}/audio-files`
- `GET /api/v1/audio-files/{audio_file_id}/download`

### Mapeo de datos

Cada nota del backend (`NoteSegmentResponse`) se transforma en el modelo de nota
del frontend:

| Backend | Frontend | Uso |
| --- | --- | --- |
| `id` | `id` | Selección y clave de React |
| `segment_index` | `segmentIndex` | Orden estable |
| `start_time` | `start`, `end` | Posición y duración en el piano roll |
| `end_time` | `end`, `duration` | Fin y duración |
| `detected_midi` | `detectedMidi` | Referencia de altura |
| `note_name` | `pitch`, `row` | Nombre y fila del piano roll |
| `frequency_hz` | `frequencyHz` | F0 por segmento y detalle |
| `deviation_cents` | `cents` | Desviación mostrada |
| `confidence` | `confidence` | Confianza mostrada |

Las respuestas se validan antes de renderizarse. Las notas sin altura o sin
tiempos válidos se omiten y se informa el número de notas descartadas. Un
análisis `completed` con `notes: []` se trata como un resultado válido sin notas
(silencio, percusión o material no vocal).

### Estados cubiertos

- Sin audio en el proyecto.
- Audio cargando o forma de onda no disponible.
- Sin análisis iniciado.
- Análisis en cola/procesando con polling y reintentos de red.
- Análisis completado con notas.
- Análisis completado sin notas.
- Respuesta inválida o notas incompletas.
- Error del backend, pérdida de sesión y tiempo de espera (5 minutos).
- `409` con referencia local recuperable.
- `409` sin referencia local: estado de conflicto explícito.
- Proyecto o análisis eliminado (`404`).

### Persistencia local

- `dolean_analysis_reference_{audio_file_id}` guarda `analysisId`, `jobId`,
  `status` y `updatedAt`.
- Los análisis se recuperan al volver a abrir la vista del mismo audio en el mismo
  navegador.
- Las notas editadas se guardan por proyecto junto con el `analysis_id` de origen.
  Si el análisis sigue siendo el mismo, se restauran los cambios locales; si
  cambia, se aplican las notas nuevas.
- Los cambios locales sin guardar no se sobrescriben silenciosamente cuando
  termina un análisis nuevo; se muestra un aviso.

### Limitaciones y requisitos pendientes del backend

La recuperación entre dispositivos y la curva F0 por frame requieren cambios de
backend. Están documentados por separado en
[`docs/sprint-3-backend-requirements.md`](docs/sprint-3-backend-requirements.md):

- **G1**: `GET /api/v1/audio-files/{audio_file_id}/analyses` para listar análisis
  por audio y resolver conflictos/recuperar trabajos.
- **G2**: `GET /api/v1/analyses/{analysis_id}/pitch-track` para obtener F0 por
  frame con huecos explícitos.

Mientras no existan, el frontend usa `localStorage` y dibuja F0 por segmento sin
interpolar.

## Arquitectura frontend

El código se organiza con Feature-Sliced Design (FSD), manteniendo dependencias desde las capas de mayor nivel hacia las de menor nivel:

```text
src/
├── app/         # composición, rutas, proveedores y estilos globales
├── pages/       # pantallas asociadas a rutas
├── widgets/     # bloques de interfaz reutilizables, como navegación y layouts
├── features/    # acciones de usuario: audio, análisis, transporte y autenticación
├── entities/    # modelos de usuario, proyectos, notas y análisis
└── shared/      # UI genérica, almacenamiento local y cliente HTTP
```

Las dependencias entre capas apuntan hacia abajo; los imports entre slices usan sus archivos `index.js` como API pública. La capa `app` compone rutas y proveedores; las entidades exponen su estado y repositorios; las features encapsulan acciones y reglas de aplicación.

La lógica de edición de notas y autenticación se mantiene separada de las pantallas. Los repositorios de sesión y proyectos aíslan el almacenamiento; el cliente HTTP lee `VITE_API_BASE_URL`. El flujo de autenticación usa los endpoints `/api/v1/auth/register`, `/login`, `/refresh` y `/logout`.

El repositorio de proyectos consume el CRUD autenticado de `/api/v1/projects`. La carga, listado y descarga de audio usan `/api/v1/projects/{project_id}/audio-files` y `/api/v1/audio-files/{audio_file_id}/download`. La entidad `analysis` encapsula el cliente HTTP, el mapeo/validación de respuestas, el repositorio de referencias locales y las utilidades de la trayectoria F0. La feature `analyze-audio` contiene el hook de polling y manejo de estados. El frontend requiere una sesión válida y que el backend esté activo y acepte CORS desde el origen configurado.

Las reglas de autenticación, el mapeo de proyectos y notas, la normalización de análisis, las referencias locales, la trayectoria F0, las respuestas de error y la validación básica de audio tienen pruebas ejecutables con `npm test`. La compilación de producción se valida con `npm run build`.

## Pruebas y compilación

```bash
npm test
npm run build
```

`npm test` ejecuta las pruebas con `node --test`. `npm run build` valida la
compilación de Vite y genera `dist/`.

## Compilar para despliegue

```bash
npm run build
```

Vite genera la aplicación estática en `dist/`.

Para comprobar la compilación localmente:

```bash
npm run preview
```

## Despliegue sugerido

### Netlify
- Build command: `npm run build`
- Publish directory: `dist`
- El archivo `public/_redirects` incluido permite que las rutas de React Router funcionen como SPA.

### Vercel
- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Se incluye `vercel.json` con fallback para rutas de la SPA.

## Estructura

```text
dolean-frontend/
├── public/
│   ├── favicon.svg
│   └── _redirects
├── src/
│   ├── app/
│   │   ├── App.jsx
│   │   ├── providers/
│   │   ├── routes/
│   │   └── styles.css
│   ├── entities/
│   │   ├── analysis/
│   │   ├── note/
│   │   ├── project/
│   │   └── user/
│   ├── features/
│   │   ├── analyze-audio/
│   │   ├── authentication/
│   │   ├── create-project/
│   │   ├── import-audio/
│   │   └── transport/
│   ├── pages/
│   │   ├── analysis/
│   │   ├── dashboard/
│   │   ├── editor/
│   │   ├── login/
│   │   ├── projects/
│   │   ├── register/
│   │   └── settings/
│   ├── shared/
│   │   ├── api/
│   │   ├── lib/
│   │   ├── styles/
│   │   └── ui/
│   ├── widgets/
│   │   ├── app-shell/
│   │   ├── auth-layout/
│   │   ├── note-inspector/
│   │   ├── piano-roll/
│   │   ├── pitch-trajectory/
│   │   ├── transport-bar/
│   │   └── waveform-timeline/
│   ├── main.jsx
│   └── app/styles.css
├── docs/
│   └── sprint-3-backend-requirements.md
├── index.html
├── .env.example
├── package.json
├── vite.config.js
├── vercel.json
└── README.md
```

## Integración completa con el backend desplegado

Backend de producción: `https://dolean-api.onrender.com` (documentación en `/docs`).
Configura `VITE_API_BASE_URL=https://dolean-api.onrender.com` (en `.env.local` o en las variables
del hosting). El cliente elimina un `/api/v1` final para no duplicar el prefijo.

| Endpoint | Dónde se usa |
|---|---|
| `GET /api/v1/health`, `GET /api/v1/ready` | Configuración → Estado del backend |
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Registro, inicio de sesión, renovación automática y cierre |
| `POST /auth/forgot-password`, `/auth/reset-password` | `/forgot-password` y `/reset-password?token=…` |
| `GET/PATCH /users/me`, `PUT /users/me/password` | Configuración → Perfil y Cambiar contraseña |
| `GET/POST /projects`, `GET/PATCH/DELETE /projects/{id}` | Dashboard, Proyectos y apertura directa del editor |
| `POST/GET /projects/{id}/audio-files` | Carga (con progreso) y lista de audios |
| `GET/DELETE /audio-files/{id}`, `GET /audio-files/{id}/download` | Metadatos, borrado y reproducción del original |
| `POST /audio-files/{id}/analyses`, `GET /jobs/{id}`, `GET /analyses/{id}`, `GET /analyses/{id}/notes` | Análisis con polling y notas reales |
| `POST /audio-files/{id}/corrections`, `GET /jobs/{id}` | Editor → **Aplicar corrección** (polling del trabajo) |
| `GET /audio-files/{id}/versions`, `GET /versions/{id}`, `GET /versions/{id}/download` | Selector de versiones, comparación **A/B real** y exportación del WAV corregido |

La corrección envía las notas que editaste en el piano-roll (`target_midi` = nota mostrada);
si no editaste ninguna, lleva todas las notas detectadas a su semitono más cercano.
En el plan gratuito del backend el análisis y la corrección pueden tardar unos minutos.
