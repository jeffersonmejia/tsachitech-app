# Zaracay Resiliente · Río Pove

Plataforma demostrativa para conocer y explorar el riesgo de inundación en el barrio Zaracay, Santo Domingo, Ecuador. Reúne monitoreo preventivo, un simulador 3D del territorio y una experiencia móvil instalable para consultar información y rutas de evacuación.

> **Importante:** esta herramienta es informativa y demostrativa. No reemplaza las alertas oficiales, los servicios de emergencia ni las instrucciones de las autoridades.

## Funcionalidades

- **Monitoreo preventivo:** consulta del pronóstico y señales relacionadas con la lluvia y el nivel del río.
- **Simulador 3D:** visualización del terreno y exploración de escenarios hidrológicos.
- **Plan de evacuación:** generación de recomendaciones con IA cuando se configura Gemini.
- **Experiencia móvil (PWA):** interfaz instalable con mapas, alertas y datos de respaldo para uso sin conexión.
- **Proyecto Android nativo:** aplicación Kotlin disponible en [`android-apk`](./android-apk/README.md).

## Requisitos

- Node.js `20.19+` o `22.12+`.
- npm.

## Ejecución local

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Copia `.env.example` a `.env` y añade las claves necesarias para las funciones que quieras usar.
3. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

4. Abre [http://localhost:3000](http://localhost:3000).

El servidor inicia la aplicación web y su API. El pronóstico incluye datos de respaldo; algunas funciones requieren conexión a internet o claves de API.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `GEMINI_API_KEY` | Clave de Gemini para generar planes de evacuación con IA. |
| `VITE_GOOGLE_MAPS_API_KEY` | Clave de Google Maps Platform para el panel de radar. |
| `SMS_BRIDGE_TOKEN` | Token compartido para autenticar un teléfono Android puente de SMS. |
| `APP_URL` | URL pública de la aplicación para enlaces y callbacks. |

Configura las variables en `.env` para desarrollo local o en el gestor de variables de entorno de tu plataforma. No publiques claves ni las incluyas en el repositorio.

## Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo en el puerto `3000` (o en `PORT`, si está definido). |
| `npm run build` | Genera la versión de producción en `dist/`. |
| `npm start` | Inicia el servidor en modo producción; requiere haber generado `dist/`. |
| `npm run preview` | Inicia la vista previa de Vite para el build. |
| `npm run lint` | Comprueba los tipos de TypeScript. |

Para compilar y ejecutar en modo producción:

```bash
npm run build
npm start
```

## API principal

- `GET /api/weather` — pronóstico y condiciones meteorológicas.
- `GET /api/elevation` — datos de elevación para el terreno.
- `POST /api/evacuation-plan` — generación de un plan de evacuación.
- `/api/mobile/*` — registro y paquete de datos móviles.
- `/api/sms/*` — cola de alertas y comunicación con el teléfono puente.

Las rutas de SMS requieren configurar `SMS_BRIDGE_TOKEN` para autenticar el teléfono puente.

## Aplicación Android

El proyecto nativo está en [`android-apk`](./android-apk/). Consulta su [README](./android-apk/README.md) para generar el APK y configurar la conexión con el servidor.

## Tecnologías

- React, TypeScript y Vite.
- Three.js para la visualización 3D.
- Express para el servidor y la API.
- Firebase, Google Maps y Gemini para las integraciones correspondientes.
- PWA con soporte de instalación y caché offline.
