# App HYDRO-ROV (Android) · módulo Inspección en campo

La app es el mismo programa de análisis (`../analisis`) empaquetado con Capacitor, más un complemento nativo que
maneja el robot de inspección (Huazhuo P2101 / VEVOR WR030):

| Pieza | Archivo |
|---|---|
| Módulo web (en el navegador explica y ofrece la descarga; en la app maneja el robot) | `analisis/campo.js`, `analisis/campo.css` |
| Protocolo del robot (paquete, cifrado, CRC) | `android/app/src/main/java/com/hydrorov/analisis/robot/Protocolo.java` |
| Sesión con el robot, latido, carrete, reloj de las cámaras | `.../robot/RobotCliente.java` |
| Video en vivo RTSP (LibVLC), fotos y grabación MP4 | `.../robot/VideoVivo.java` |
| Puente con el programa web | `.../robot/RobotPlugin.java` |

Red del robot: control `192.168.1.50:2000`, carrete `192.168.1.2:8080`, cámaras `rtsp://192.168.1.100/main` y
`rtsp://192.168.1.10/main` (reloj en el puerto 8100). Detalle completo en el proyecto: `protocolo-robot-p2101.md`.

## Cómo llegan las capturas al informe

Cada foto y video se guarda primero en la app (sin señal funciona igual). Con señal, la app usa las mismas funciones
del servidor que el editor: `subirFoto`, `videoIniciar`/`videoTrozo` y `obtener`/`guardar`. Las fotos entran como
hallazgos del tramo con la distancia del carrete, el código y el grado; el video queda como video del tramo y las fotos
tomadas mientras grababa quedan marcadas en su segundo. Si el tramo se creó en campo, se crea en el informe.
**No se modificó el servidor (Apps Script).**

## Compilar

- En GitHub: Actions → **App Android** → Run workflow, con la versión. Requiere los secretos
  `ANDROID_KEYSTORE_B64` y `ANDROID_KEYSTORE_PASSWORD` (Settings → Secrets and variables → Actions).
  La clave de firma (`hydrorov.jks`, alias `hydrorov`) y su contraseña se entregaron a Juan José Ospina; deben
  guardarse en el Drive de HYDRO-ROV (carpeta «HYDRO - ROV» › App), nunca en este repositorio, que es público.
  Todas las versiones deben firmarse con esa misma clave para instalarse encima de la anterior.
- En un equipo: `npm ci && npm run sync && cd android && ./gradlew assembleRelease` (Node 24, JDK 21, SDK de Android).

La app compilada se publica junto al programa: `analisis/app/HYDRO-ROV.apk` → `https://hydro-rov.com/analisis/app/HYDRO-ROV.apk`
(es el enlace del botón «Descargar la app» del módulo). Se compila solo para ARM de 64 bits para no pasar de 100 MB por archivo.
Para publicar una versión nueva: subir `APP_VERSION_CODE`, compilar firmado con la misma clave y reemplazar ese archivo.

## Estado anterior y reversión

- Versión en producción antes de este cambio: **1.13.8** (commit `0209bd6`).
- Cambios en el programa web 1.14.0: nuevos `campo.js` y `campo.css`; en `index.html` el enlace del menú, la sección
  y los scripts; en `app.js` la ruta `#campo`, el título, y, **solo dentro de la app Android**, recordar el usuario para
  abrir sin señal. En el navegador el comportamiento de ingreso no cambia.
- Reversión: `git revert` del commit de la 1.14.0 (o volver a publicar `0209bd6`). Los informes no se tocan.
  La app ya instalada sigue funcionando con su copia del programa; las capturas que tenga pendientes siguen en el equipo.
