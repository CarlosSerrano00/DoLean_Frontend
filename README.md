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

El backend requiere contraseñas de 8 a 128 caracteres para el registro. El nombre ingresado en el registro solo se conserva en `sessionStorage` durante la sesión actual; el contrato de registro recibe únicamente correo y contraseña. Los tokens de acceso y renovación también se guardan en `sessionStorage`.

## Navegación incluida

- Inicio de sesión
- Registro de cuenta conectado al backend
- Dashboard
- Creación de proyectos
- Listado y búsqueda de proyectos
- Editor de audio con forma de onda del audio importado y piano-roll interactivo
- Selección y ajuste visual de notas
- División visual de notas
- Reproductor de demostración y comparación A/B
- Vista de análisis con datos ilustrativos
- Configuración de perfil local

## Importante: alcance de esta versión

Este repositorio contiene el frontend. La autenticación, los proyectos y la carga/descarga de audio se integran con el backend. Aunque el backend expone los endpoints de análisis DSP, la vista de análisis y la visualización/edición de notas del frontend aún utilizan datos de demostración.

Las siguientes acciones siguen siendo demostrativas o locales:
- Las notas del editor y el análisis mostrado en pantalla utilizan datos de ejemplo.
- La comparación A/B alterna el estado visual; no aplica corrección al audio.
- Guardar conserva las notas y ajustes de interfaz localmente.
- Exportar WAV descarga el audio original, sin corrección de afinación.

La importación admite WAV y MP3 de hasta 50 MB y 3 minutos. Los archivos se cargan al backend con progreso visible, y las tomas de micrófono se convierten a WAV antes de la carga. La reproducción usa el audio real y comunica errores de archivos no disponibles o no reproducibles.

## Arquitectura frontend

El código se organiza con Feature-Sliced Design (FSD), manteniendo dependencias desde las capas de mayor nivel hacia las de menor nivel:

```text
src/
├── app/         # composición, rutas, proveedores y estilos globales
├── pages/       # pantallas asociadas a rutas
├── widgets/     # bloques de interfaz reutilizables, como navegación y layouts
├── features/    # acciones de usuario y reglas de aplicación
├── entities/    # modelos y estado de usuario, proyectos y notas
└── shared/      # UI genérica, almacenamiento local y cliente HTTP
```

Las dependencias entre capas apuntan hacia abajo; los imports entre slices usan sus archivos `index.js` como API pública. La capa `app` compone rutas y proveedores; las entidades exponen su estado y repositorios; las features encapsulan acciones y reglas de aplicación.

La lógica de edición de notas y autenticación se mantiene separada de las pantallas. Los repositorios de sesión y proyectos aíslan el almacenamiento; el cliente HTTP lee `VITE_API_BASE_URL`. El flujo de autenticación usa los endpoints `/api/v1/auth/register`, `/login`, `/refresh` y `/logout`.

El repositorio de proyectos consume el CRUD autenticado de `/api/v1/projects`. La carga, listado y descarga de audio usan `/api/v1/projects/{project_id}/audio-files` y `/api/v1/audio-files/{audio_file_id}/download`. El frontend requiere una sesión válida y que el backend esté activo y acepte CORS desde el origen configurado.

Las reglas de autenticación, el mapeo de proyectos, las respuestas de error y la validación básica de audio tienen pruebas ejecutables con `npm test`.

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
│   │   └── routes/
│   ├── entities/
│   │   ├── note/
│   │   ├── project/
│   │   └── user/
│   ├── features/
│   │   ├── authentication/
│   │   └── create-project/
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
│   │   └── ui/
│   ├── widgets/
│   │   ├── app-shell/
│   │   └── auth-layout/
│   ├── main.jsx
│   └── app/styles.css
├── index.html
├── .env.example
├── package.json
├── vite.config.js
├── vercel.json
└── README.md
```
