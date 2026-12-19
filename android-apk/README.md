# Alerta Zaracay — Proyecto Android Nativo (APK Material 3)

Aplicación nativa Android en **Kotlin + Jetpack Compose + Material Design 3** para alertas de inundación del Río Pove (Barrio Zaracay, Santo Domingo, Ecuador).

## Capacidades Incluidas
- **Intercepción SMS sin internet (`SmsAlertReceiver`)**: Recibe alertas por señal celular 2G/3G/4G de voz sin datos móviles ni Wi-Fi, guarda el historial en **Room (SQLite)** y dispara notificación crítica con alarma y vibración.
- **Mapa 2D Offline + Zonas Críticas + Ruta Segura**: Funciona en modo avión con los 3 puentes, 5 refugios altos y ubicación GPS nativa (`FusedLocationProviderClient`).
- **Pre-registro y Modo Descarga Offline**: Valida celulares de Ecuador (`+5939XXXXXXXX`) y almacena el paquete offline localmente.
- **Modo Prueba Independiente de tu Ubicación**: 5 ubicaciones virtuales en Zaracay + 5 alertas de prueba (Verde, Amarilla, Naranja, Roja y Corte de Internet).
- **Material Design 3 Profesional**: Superficies tonales claro/oscuro, `NavigationBar`, `FloatingActionButton`, íconos Material Symbols Rounded y Adaptive Launcher Icon.

## Cómo generar el `.apk` en Android Studio (3 pasos)
1. Abre esta carpeta (`android-apk`) en **Android Studio Ladybug / Meerkat** o superior.
2. En `app/build.gradle.kts`, actualiza `API_BASE_URL` con la URL pública de tu servidor del Gemelo Digital.
3. En el menú superior selecciona **Build → Build Bundle(s) / APK(s) → Build APK(s)**. El archivo `.apk` se generará en `app/build/outputs/apk/debug/app-debug.apk` listo para instalar en cualquier Android.

## Conexión del Teléfono Puente Android ("SMS Gratis")
Para enviar SMS reales sin pagar tarifas por mensaje en la nube:
- Usa un teléfono Android con chip ecuatoriano de SMS ilimitados (Claro/Movistar/CNT) + power bank.
- Configura el endpoint del servidor `/api/sms/bridge/pull`, `/api/sms/bridge/ack` y `/api/sms/bridge/heartbeat` con el encabezado `Authorization: Bearer <SMS_BRIDGE_TOKEN>`.
