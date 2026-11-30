# HYDRO-ROV · Análisis — puesta en marcha

## Arquitectura

| Pieza | Dónde vive | Qué hace |
|---|---|---|
| Aplicación web (`analisis/`) | GitHub Pages, repo `jjospinagon/hydro-rov` | Ingreso, informes, consola de video, fotos, perfil del tramo, exportación PDF y Word (en el navegador) |
| Servidor (`servidor/Codigo.gs`) | Google Apps Script de **jjospinagon@gmail.com** | Usuarios y sesiones, guardado en Drive, subida de video por trozos, copias de los exportados |
| Datos | Google Drive de jjospinagon@gmail.com → carpeta **HYDRO-ROV · Informes de inspección** | `AAAA / MM · Mes / HR-AAAA-NNN · título /` con `informe.json`, `fotos/`, `videos/`, `exportados/` (mes = fecha de inspección; si cambia, la carpeta se mueve sola). En la raíz queda también `_sistema/`. |

## 1. Publicar el servidor (una sola vez)

1. Con la cuenta **jjospinagon@gmail.com** abrir <https://script.google.com> → **Nuevo proyecto**. Nombre: `HYDRO-ROV Análisis`.
2. Pegar el contenido de `Codigo.gs` en el archivo `Código.gs`.
3. Configuración del proyecto (⚙) → marcar «Mostrar el archivo de manifiesto appsscript.json» → pegar el contenido de `appsscript.json`.
4. En el editor elegir la función **`instalar`** → **Ejecutar** → aceptar los permisos (Drive y conexión externa). Crea la carpeta raíz, los dos creadores con clave `0000` y comparte la carpeta con ing.jjgomezm@gmail.com.
5. **Implementar → Nueva implementación → Aplicación web**
   - Ejecutar como: **Yo (jjospinagon@gmail.com)**
   - Quién tiene acceso: **Cualquier usuario**
6. Copiar la URL que termina en `/exec` y pegarla en `analisis/config.js` → `API: '…/exec'`. Publicar el cambio en GitHub.

> Al cambiar el código del servidor: **Implementar → Gestionar implementaciones → editar → Nueva versión**. Así la URL `/exec` no cambia.

## 2. Dirección analisis.hydro-rov.com

La app queda servida en `https://hydro-rov.com/analisis/`. Para entrar por `analisis.hydro-rov.com` (dominio en Cloudflare), cualquiera de estas dos:

- **Cloudflare Pages (la dirección no cambia en la barra):** Workers & Pages → Crear → Pages → Conectar con Git → repo `jjospinagon/hydro-rov`, sin comando de compilación, directorio de salida `analisis` → Dominios personalizados → `analisis.hydro-rov.com`.
- **Redirección:** registro DNS `analisis` (AAAA `100::`, proxied) + Regla de redirección `analisis.hydro-rov.com/*` → `https://hydro-rov.com/analisis/` (301).

## 3. Primer ingreso

- Usuarios creadores: `jjospinagon@gmail.com` y `ing.jjgomezm@gmail.com`, clave inicial `0000`.
- En el primer ingreso el sistema obliga a crear una contraseña propia (mínimo 8 caracteres, letras y números). Mientras no se cambie, el servidor no atiende ninguna otra acción.
- **Hacer el primer ingreso de ambos creadores apenas quede publicado**: hasta ese momento la clave `0000` es la única barrera.
- Nuevos usuarios (Usuarios → Agregar): el sistema genera una clave temporal que se muestra una sola vez.

## Seguridad implementada

- Contraseñas guardadas solo como HMAC-SHA256 iterado (1.000 vueltas) con sal propia; nunca en texto.
- 5 intentos fallidos → bloqueo de 15 minutos; máximo 40 intentos de ingreso por minuto en todo el sistema.
- Sesión con token aleatorio de 256 bits (en el servidor solo su huella SHA-256); 10 h renovables o 30 días si se marca «mantener la sesión».
- Cambio de clave cierra las demás sesiones del usuario; desactivar un usuario cierra sus sesiones.
- Roles: CREADOR (todo), EDITOR (crea y edita), LECTOR (consulta y descarga). Los creadores fijos no se pueden degradar.
- Un archivo de Drive solo se entrega si pertenece a la carpeta del informe consultado; las fotos y exportados se validan por su firma binaria (JPG/PNG/PDF/DOCX).
- Control de versiones: si dos personas editan el mismo informe, el segundo guardado avisa del conflicto en vez de sobrescribir.
- Registro de actividad (ingresos, fallos, bloqueos, cambios de clave, informes, videos, exportaciones) en `_sistema/_auditoria.log`.
- Política de contenido (CSP) en la app: solo scripts propios y conexión solo con Apps Script.

## Emergencia

Si un creador pierde su clave: en el editor de Apps Script ejecutar `reiniciarCreadores()` → ambas vuelven a `0000` con cambio obligatorio.

## Historial de versiones del servidor

| Versión | Cambio | Reversión |
|---|---|---|
| 1.4.0 | QR de verificación, cámaras en GMS, importación de Excel | — |
| 1.5.0 (2026-11-25) | Carpetas por año y mes; reubica una sola vez los informes existentes; poda carpetas de mes/año vacías | Implementar → Administrar implementaciones → Editar → elegir la versión 1.4.0. Las carpetas ya movidas quedan donde están y siguen funcionando, porque el índice guarda los ids, no las rutas. |
| 1.6.0 (2026-11-25) | Verificación por archivo (`verificarHuella`): la página pública identifica un PDF/Word por su huella o por el código que lleva dentro y avisa si fue modificado; cada exportación agrega su huella (lista) | Volver a la versión 5 (1.5.0). Las huellas guardadas como lista siguen siendo leídas por 1.5.0 solo como texto: la comparación de archivos de la página fallaría hasta volver a 1.6.0. |
| 1.7.0 (2026-11-25) | Formato alterno de emisión: acción `consecutivoAlterno` asigna IT-AAAA-NNN por informe (propiedad CONSEC_ALT_AAAA, campo `alt` del índice); sin emisión ni QR | Volver a la versión 6 (1.6.0). Con 1.6.0 el botón «Formato alterno» falla al pedir el consecutivo; el formato HYDRO-ROV sigue igual. |
| 1.8.0 (2026-11-25) | Campo `muestra` en el índice: el informe de muestra de la web se lista pero no suma en indicadores ni mapa | Volver a la versión 7 (1.7.0): el informe de muestra volvería a contarse en los indicadores. |
| 1.9.0 (2026-11-26) | Módulos Cotizaciones (COT-AAAA-NNN; formato sin membrete PTE-AAAA-NNN; carpeta Cotizaciones/AAAA en Drive) y Agenda (_sistema/_agenda.json), copia de cada evento en el calendario «HYDRO-ROV · Agenda» con hydrorov.co@gmail.com como invitado, avisos por usuario (_avisos.json) y notificaciones Web Push con firma VAPID propia (_push.json, propiedades VAPID_D y VAPID_PUB). **Nuevo permiso: Google Calendar** (`https://www.googleapis.com/auth/calendar` en appsscript.json). Antes de publicar: guardar el código y el manifiesto en el editor, ejecutar `autorizarCalendario()` y aceptar el permiso con la cuenta propietaria. | Volver a la versión 8 (1.8.0). Los informes siguen igual; los módulos Cotizaciones y Agenda de la app mostrarán «Acción desconocida» y no llegarán notificaciones. Los archivos _cotizaciones.json, _agenda.json, _avisos.json y _push.json, y la carpeta Cotizaciones, quedan en Drive sin uso y se retoman al volver a 1.9.0. El calendario «HYDRO-ROV · Agenda» se puede conservar o borrar a mano. |
| 1.9.1 (2026-11-29) · implementación versión 10 | Agenda: el evento se escribe directo en el calendario principal de la cuenta de la empresa (CAL_DESTINO, sin invitación que aceptar) cuando esa cuenta comparte su calendario con la cuenta propietaria del script con permiso «Hacer cambios en los eventos»; mientras tanto, respaldo con invitación como en 1.9.0. Recordatorios emergentes (visita: 2 h y 30 min; trabajo: 18 h y 30 min). Función `pasarAgendaAlCalendarioDeHydrorov()` para trasladar los eventos vigentes. Ubicación de cada evento (lat, lng, enlace de Google Maps) con enlaces de Google Maps y Waze en la descripción del evento. | Volver a la versión 9 (1.9.0): los eventos vuelven a llegar como invitación desde «HYDRO-ROV · Agenda». |
| 1.10.0 (2026-11-29) · implementación versión 11 | Módulo Contabilidad (solo creadores): _sistema/_contabilidad.json con cuentas, ingresos y gastos con sus pagos, movimientos de tesorería y ajustes; soportes en «Contabilidad/AAAA/MM - Mes»; exportes a Excel en «Contabilidad/Exportes para el contador». Acciones nuevas cont*. Sin permisos nuevos. | Volver a la versión 10 (1.9.1). El módulo Contabilidad mostrará «Acción desconocida»; el archivo _contabilidad.json y la carpeta Contabilidad quedan en Drive sin uso y se retoman al volver a 1.10.0. |
| 1.10.1 (2026-11-29) · implementación versión 12 | Contabilidad: acción contImportar (importación de gastos e ingresos desde Excel, todo o nada, hasta 500 filas). Sin permisos nuevos. | Volver a la versión 11 (1.10.0): el botón «Importar desde Excel» responderá «Acción desconocida»; lo demás sigue igual. |
| 1.11.0 (2026-11-29) · implementación versión 13 | Rol nuevo AUXILIAR (auxiliar de gastos): solo entra a Contabilidad → Gastos; registra e importa gastos, carga soportes y edita o borra solo los gastos que registró. No ve informes, cotizaciones, agenda, ingresos, saldos ni informes contables. Cada registro avisa a los socios. Sin permisos nuevos. | Volver a la versión 12 (1.10.1): los usuarios AUXILIAR quedan sin acceso (el rol no existe en esa versión); desactívelos antes. |
| 1.11.1 (2026-11-29) · implementación versión 14 | El rol AUXILIAR se reemplaza por CONTABLE: quien lleva la contabilidad ve y edita todo el módulo de Contabilidad (ingresos, gastos, cuentas, movimientos, informes, ajustes y exportación), y nada más (no informes, cotizaciones, agenda ni usuarios). Sus registros avisan a los socios. Sin permisos nuevos. | Volver a la versión 13 (1.11.0): los usuarios CONTABLE quedan sin acceso; desactívelos antes. |
| 1.12.0 (2026-11-29) · implementación versión 15 | (1) Contabilidad: los soportes y exportes se guardan en «HYDRO - ROV / 02 Contabilidad / Gastos·Ingresos·Movimientos / AAAA / MM - Mes»; propiedad CONT_RAIZ_ID. Función `crearCarpetasHydroRov()` (ejecutar una vez desde el editor): crea las subcarpetas de la empresa y mueve los soportes existentes. (2) Agenda: `geocodificar` (geocodificador de Google del servicio Maps de Apps Script, sin llave, caché 6 h) y `historial` de fechas al reprogramar (motivo en el aviso). Sin permisos nuevos. | Volver a la versión 14 (1.11.1): los soportes nuevos vuelven a la carpeta de la app; los ya movidos se quedan en «02 Contabilidad». El buscador usa solo OpenStreetMap y no se guarda historial de fechas. |
| 1.13.0 (2026-11-29) · implementación versión 16 | (1) Usuarios: ya no se muestran claves temporales. Al crear un usuario o restablecer su clave el servidor envía un correo de HYDRO-ROV (remitente «HYDRO-ROV», respuesta a contacto@hydro-rov.com) con un enlace de un solo uso, válido 72 h (`#activar=…`; solo se guarda su huella SHA-256). Acciones públicas nuevas: `invitacion`, `activar`, `olvide` («¿Olvidó su contraseña?», un enlace cada 10 min por correo, no anula la clave vigente). (2) `usuarioEliminar` (solo creadores; no a sí mismo ni a los creadores fijos): borra el usuario, cierra sus sesiones y quita sus notificaciones y avisos; el registro de actividad se conserva. (3) Frontend: indicador de trabajo en curso en toda la app (barra, cursor, botón con giro y bloqueado, aviso «Guardando…»). Sin permisos nuevos (ya usaba envío de correo). | Volver a la versión 15 (1.12.0): los enlaces enviados dejan de funcionar y el creador vuelve a ver la clave temporal (botón «Reiniciar clave»); un usuario eliminado no se recupera (se crea de nuevo). |
| 1.13.1 (2026-11-29) · implementación versión 17 | Agenda: el evento llega al calendario de Google sin «(por confirmar)» en el título; la descripción dice «Agendado» / «Aprobado». La aprobación se hace en la app (botones Aprobar / No aprobar en la tarjeta y en el evento; «No aprobar» lo cancela y lo quita del calendario). Avisos «aprobada» / «no aprobada». Tras publicar se ejecuta `pasarAgendaAlCalendarioDeHydrorov()` para quitar el rótulo a los eventos ya creados. Frontend: un solo indicador de carga (el botón que gira o el aviso flotante). | Volver a la versión 16 (1.13.0): los eventos que se guarden de nuevo vuelven a llevar «(por confirmar)». |
| 1.13.2 (2026-11-29) · solo la app (servidor sin cambios, sigue la versión 17) | (1) Inicio = «Mapa de trabajos» (inicio.js): inspecciones con sus tramos, trabajos y visitas de la agenda con punto, con lista y capas; Informes → «Mapa» lleva ahí. (2) Menú lateral que se oculta o se fija en computador (preferencia en el equipo, `hr_menu`). (3) Contabilidad: gráficos en el Resumen (ingresos y gastos por mes, utilidad acumulada, flujo de caja, disponible, categorías, clientes, cartera por edades, saldos), reportes para imprimir o guardar en PDF (12 secciones, período libre) e «Importar desde Excel» en el encabezado y en «Registrar gasto». | Volver al commit anterior de GitHub Pages (git revert del commit 1.13.2). |
| 1.13.3 (2026-11-29) · solo la app | Botón «Mapa de trabajos» en la barra superior de todos los módulos para volver al menú (se oculta en el propio mapa y para el perfil contable). El mapa de trabajos abre mostrando toda Colombia, con «Toda Colombia» y «Acercar a los trabajos». | git revert del commit 1.13.3. |
| 1.13.4 (2026-11-30) · implementación versión 18 | Contabilidad, IVA: el formulario y el formato de Excel piden un solo «Valor» y cómo viene el IVA (no tiene · ya incluye 19 %/5 % · se suma 19 %/5 % · escribir el IVA); la app calcula base e IVA. Se guardan `ivaModo` e `ivaPct`. Al corregir un registro cuyo único pago supera el nuevo neto, la app ofrece ajustar el pago (`contDoc` con `ajustarPago`, queda en auditoría como `cont_pago_ajustado`). El Excel viejo (columnas «Valor antes de IVA» e «IVA») se sigue leyendo. | Volver a la versión 17 (1.13.1) y git revert del commit 1.13.4. Los campos `ivaModo`/`ivaPct` guardados no afectan a la versión anterior. |
| 1.13.5 (2026-11-30) · solo app (servidor sigue en versión 18) | Contabilidad, préstamos de los socios: un gasto pagado desde el bolsillo de un socio queda «Préstamo de socio» y cuenta como por pagar (a ese socio) hasta que la empresa se lo devuelva con un Reembolso; la devolución se aplica del gasto más antiguo al más nuevo. Bolsillo compartido «Los dos socios» (se crea solo). Formulario de gasto: «¿Cómo se pagó?» con Pagó la empresa · Préstamo de un socio · Por pagar al proveedor. Excel de gastos: columna «Forma de pago» (lista) y «Cuenta o bolsillo que pagó»; el formato viejo («Pagado desde (cuenta)») se sigue leyendo. Cartera: préstamos de socios por devolver. No cambia datos guardados: es una lectura distinta de los mismos pagos. | git revert del commit 1.13.5 (la cuenta «Bolsillo compartido» creada queda; se puede desactivar desde Cuentas). |
| 1.13.6 (2026-11-30) · implementación versión 19 | Contabilidad: cada pago se puede editar (de qué cuenta o bolsillo salió la plata, si se le debe al socio, valor, fecha, referencia) con la acción nueva `contPagoEditar` (auditoría `cont_pago_editado` con el antes y el después). Un pago desde el bolsillo de un socio puede marcarse `aporte: true`: no se le devuelve y no queda como deuda (la app lo muestra como aporte de socios). Formulario y Excel: «Lo pagó un socio» con «¿Se le debe devolver?» y forma de pago «Aporte de un socio (no se devuelve)». Arreglo: los campos de valor con centavos mostraban la parte entera redondeada (69.663,86 se veía 69.664,86). | Volver a la versión 18 (1.13.4) y git revert del commit 1.13.6. Los pagos con `aporte` siguen guardados; la versión anterior los lee como préstamo. |
