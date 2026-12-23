/* HYDRO-ROV · Análisis — módulo Inspección en campo (1.14.0)
   Maneja el robot de inspección (Huazhuo P2101 / VEVOR WR030) desde la app HYDRO-ROV para Android: video en vivo,
   joystick táctil, cámara, luces, metraje del carrete e inclinación. Cada foto y cada video quedan amarrados al informe,
   al tramo y al metro del cable. Sin señal todo se guarda en el equipo; al volver la señal se sube solo a la carpeta
   del informe en Drive (mismas funciones del servidor que usa el editor: subirFoto, videoIniciar/videoTrozo, guardar)
   y los hallazgos aparecen en el tramo, listos para el informe.
   En el navegador el módulo explica el uso y ofrece la descarga de la app. */
'use strict';
(function () {
const HR = window.HR, U = HR.ui, S = HR.S;
const { $, $$, ico, uid, sleep, hoy } = U;
/* el video lo dibuja la app por encima de la página: se oculta mientras hay una pregunta en pantalla */
async function confirmar(t, x, b, p) {
  if (!E.vivo) return U.confirmar(t, x, b, p);
  try { await R.videoPosicion({ x: 0, y: 0, w: 0, h: 0 }); } catch (e) { /* nada */ }
  try { return await U.confirmar(t, x, b, p); } finally { posVideo(); }
}
const esc = HR.esc, nf = HR.nf, GRADOS = HR.GRADOS, COD = HR.COD;
window.HRMod = window.HRMod || {};

const CAP = window.Capacitor;
const NATIVO = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
const R = NATIVO ? (CAP.registerPlugin ? CAP.registerPlugin('Robot') : CAP.Plugins.Robot) : null;
HR.nativo = NATIVO;

const APK = 'https://github.com/jjospinagon/hydro-rov/releases/latest/download/HYDRO-ROV.apk';
const RED = { ip: '192.168.1.50', puerto: 2000, ipCarrete: '192.168.1.2', puertoCarrete: 8080,
  camaras: [{ n: 'Cámara 1', ip: '192.168.1.100' }, { n: 'Cámara 2', ip: '192.168.1.10' }] };
const RAPIDOS = ['GL', 'GC', 'FL', 'DJ', 'SJ', 'DF', 'RA', 'IN', 'SE', 'OB', 'CX', 'NT'];
const K_LISTA = 'hr_campo_lista', K_DET = 'hr_campo_det_', K_COLA = 'hr_campo_cola', K_SEL = 'hr_campo_sel';

const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { HR.toast('El equipo no tiene espacio para guardar el registro.', 'err'); return false; } };
const cola = () => leer(K_COLA, []);
const ponerCola = (c) => guardar(K_COLA, c);
const metros = (v) => (v == null || isNaN(v) ? '—' : nf(v, 2) + ' m');
const grados = (v) => (v == null || isNaN(v) ? '—' : nf(v, 1) + '°');
const etq = (t) => (t.pozoIni || '¿?') + ' → ' + (t.pozoFin || '¿?');
const ahora = () => new Date().toISOString();
const fHora = (iso) => new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const E = { sel: leer(K_SEL, { infId: null, tramoId: null }), vivo: false, est: {}, cam: 0, codigo: '', grado: 0, grab: null,
  sync: false, ultimoSync: null, joy: null, oyente: null, timer: null, enLinea: navigator.onLine };

/* ============================================================ vista principal */
function vista() {
  const v = $('#v-campo');
  if (!NATIVO) return vistaNavegador(v);
  const lista = leer(K_LISTA, []), det = E.sel.infId ? leer(K_DET + E.sel.infId, null) : null, c = cola();
  const pend = c.filter((x) => x.estado !== 'subido');
  v.innerHTML = `
    <div class="cab"><div><h1 class="t">Inspección en campo</h1><p>Maneje el robot, tome fotos y grabe el video de cada tramo. Todo queda en el informe; si no hay señal, se guarda en el equipo y se sube solo después.</p></div></div>
    <div class="cp-estado">
      <span class="cp-pill ${E.enLinea ? 'ok' : 'off'}"><i></i>${E.enLinea ? 'Con señal' : 'Sin señal: se guarda en el equipo'}</span>
      <span class="cp-pill ${pend.length ? 'pend' : 'ok'}"><i></i>${pend.length ? pend.length + ' por subir' : 'Todo subido'}</span>
      ${E.sync ? '<span class="cp-pill pend"><i></i>Subiendo a Drive…</span>' : ''}
    </div>
    <div class="cp-grid">
      <div class="cp-card">
        <div class="cp-h"><b>1. Informe</b><button class="btn sm" data-cp="actualizar" ${E.enLinea ? '' : 'disabled'}>${ico('descarga')}Actualizar lista</button></div>
        ${lista.length ? `<label class="campo"><span>Informe que se va a inspeccionar</span><select id="cp-inf"><option value="">Elija un informe…</option>${lista.map((x) => `<option value="${esc(x.id)}" ${x.id === E.sel.infId ? 'selected' : ''}>${esc(x.id + ' · ' + x.titulo)}</option>`).join('')}</select></label>`
          : `<p class="ayuda">${E.enLinea ? 'Toque <b>Actualizar lista</b> para traer los informes.' : 'Antes de salir a campo, abra este módulo con señal para traer los informes al equipo.'}</p>`}
        ${E.sel.infId && !det ? `<p class="ayuda">Falta traer los tramos de este informe. ${E.enLinea ? 'Se están trayendo…' : 'Conéctese a internet un momento.'}</p>` : ''}
        <p class="ayuda" style="margin-top:8px">¿El informe aún no existe? Créelo en <a href="#nuevo" data-cp="nuevo">Nuevo informe</a> con señal y vuelva aquí.</p>
      </div>
      <div class="cp-card">
        <div class="cp-h"><b>2. Tramo</b>${det ? '<button class="btn sm" data-cp="tramo-nuevo">' + ico('mas') + 'Nuevo tramo</button>' : ''}</div>
        ${det ? (det.tramos.length ? `<div class="cp-tramos">${det.tramos.map((t) => `<button type="button" class="cp-tr ${t.id === E.sel.tramoId ? 'on' : ''}" data-tramo="${esc(t.id)}">
            <b>${esc(etq(t))}</b><span>${esc([t.diametro ? 'Ø ' + t.diametro + '"' : '', t.material, t.sentido, t.longitud ? nf(t.longitud) + ' m' : ''].filter(Boolean).join(' · ') || 'Sin datos del tramo')}</span>
            ${t.nuevo ? '<em>Nuevo · se crea al subir</em>' : ''}</button>`).join('')}</div>` : '<p class="ayuda">Este informe no tiene tramos. Cree uno con <b>Nuevo tramo</b>.</p>')
          : '<p class="ayuda">Elija primero el informe.</p>'}
      </div>
    </div>
    <div class="cp-iniciar">
      <button class="btn pri blq" data-cp="iniciar" ${E.sel.infId && E.sel.tramoId && det ? '' : 'disabled'}>${ico('play')}Iniciar inspección del tramo</button>
      <p class="ayuda">Encienda el robot y conecte este equipo a su red Wi-Fi antes de iniciar.</p>
    </div>
    <div class="cp-card">
      <div class="cp-h"><b>Registro de capturas</b><span>${c.length ? c.length + ' en el equipo' : ''}</span>
        <button class="btn sm" data-cp="subir" ${pend.length && E.enLinea && !E.sync ? '' : 'disabled'}>${ico('subir')}Subir ahora</button></div>
      ${c.length ? `<div class="cp-cola">${c.slice().reverse().slice(0, 60).map(filaCola).join('')}</div>` : '<p class="ayuda">Aún no hay capturas en este equipo.</p>'}
      ${c.some((x) => x.estado === 'subido') ? '<button class="btn xs" data-cp="limpiar" style="margin-top:10px">Quitar de la lista lo ya subido</button>' : ''}
    </div>`;
  if (E.sel.infId && !det && E.enLinea) traerDetalle(E.sel.infId);
  pintarMinis();
}
function filaCola(x) {
  const est = { pendiente: 'Por subir', subiendo: 'Subiendo…', subido: 'En el informe', error: 'Reintentará' }[x.estado] || x.estado;
  const cod = x.codigo ? (x.codigo + (COD[x.codigo] ? ' · ' + COD[x.codigo].n : '')) : (x.tipo === 'video' ? 'Video del tramo' : 'Foto sin código');
  return `<div class="cp-it ${esc(x.estado)}" data-it="${esc(x.id)}">
    <div class="cp-mini ${x.tipo === 'video' ? 'vid' : ''}" data-mini="${esc(x.tipo === 'foto' && x.estado !== 'subido' ? x.ruta : '')}">${x.tipo === 'video' ? ico('video') : ''}</div>
    <div class="cp-tx"><b>${esc(cod)}</b><span>${esc(x.infId + ' · ' + x.tramoEtq)} · ${x.tipo === 'video' ? esc(metros(x.distIni) + ' a ' + metros(x.distFin) + ' · ' + Math.round(x.segundos || 0) + ' s') : esc(metros(x.dist))}${x.grado ? ' · G' + x.grado : ''}</span><span>${esc(fHora(x.fecha))}</span></div>
    <span class="cp-est">${esc(est)}${x.p != null && x.estado === 'subiendo' ? ' ' + Math.round(x.p * 100) + '%' : ''}</span></div>`;
}
async function pintarMinis() {
  for (const el of $$('#v-campo [data-mini]')) {
    const r = el.dataset.mini; if (!r) continue;
    try { const i = await R.info({ ruta: r }); if (i.mini) el.style.backgroundImage = `url("${i.mini}")`; } catch (e) { /* sin miniatura */ }
  }
}

function vistaNavegador(v) {
  v.innerHTML = `
    <div class="cab"><div><h1 class="t">Inspección en campo</h1><p>El robot se maneja desde la app HYDRO-ROV en una tableta o celular Android conectado al Wi-Fi del robot.</p></div></div>
    <div class="cp-grid">
      <div class="cp-card">
        <div class="cp-h"><b>Instalar la app en la tableta</b></div>
        <ol class="cp-pasos">
          <li>Abra esta página desde la tableta o el celular Android, con internet.</li>
          <li>Toque <b>Descargar la app</b>. Si Android pregunta, permita instalar apps de esta fuente.</li>
          <li>Abra <b>HYDRO-ROV</b> e ingrese con su usuario y contraseña de siempre (la primera vez necesita internet).</li>
          <li>En el menú, entre a <b>Inspección en campo</b> y toque <b>Actualizar lista</b> para llevar los informes al equipo.</li>
        </ol>
        <a class="btn pri blq" href="${APK}" rel="noopener">${ico('descarga')}Descargar la app (Android)</a>
        <p class="ayuda" style="margin-top:8px">Es la misma app de análisis con el módulo de campo: mismo usuario, mismos informes.</p>
      </div>
      <div class="cp-card">
        <div class="cp-h"><b>En campo</b></div>
        <ol class="cp-pasos">
          <li>Encienda el robot y conecte la tableta a su red Wi-Fi.</li>
          <li>Elija el informe y el tramo, y toque <b>Iniciar inspección</b>.</li>
          <li>Joystick para avanzar, botones para la cámara y las luces. <b>Foto</b> guarda la imagen con el metro del cable; antes puede marcar el código y el grado del hallazgo.</li>
          <li><b>Grabar</b> guarda el video del tramo.</li>
          <li>Sin señal todo queda en la tableta. Con señal se sube solo a la carpeta del informe en Drive y aparece en el tramo, listo para el informe.</li>
        </ol>
        <p class="ayuda">Para iPad y iPhone la app se instala desde un Mac; está en preparación.</p>
      </div>
    </div>`;
}

/* ============================================================ informes y tramos llevados al equipo */
async function actualizarLista() {
  try {
    const r = await HR.apiOk('listar');
    guardar(K_LISTA, r.informes.filter((x) => !x.muestra).map((x) => ({ id: x.id, titulo: x.titulo, cliente: x.cliente, municipio: x.municipio, estado: x.estado })));
    if (E.sel.infId) await traerDetalle(E.sel.infId, true);
    HR.toast('Informes listos en el equipo para trabajar sin señal.', 'ok');
  } catch (e) { HR.toast(esc(e.message), 'err'); }
  vista();
}
async function traerDetalle(id, silencio) {
  if (E.trayendo === id) return; E.trayendo = id;
  try {
    const r = await HR.apiOk('obtener', { id }, { fondo: true });
    const nuevos = (leer(K_DET + id, null) || { tramos: [] }).tramos.filter((t) => t.nuevo);
    guardar(K_DET + id, { id, titulo: (r.informe.general || {}).proyecto || id,
      tramos: r.informe.tramos.map((t) => ({ id: t.id, pozoIni: t.pozoIni, pozoFin: t.pozoFin, diametro: t.diametro, material: t.material, sentido: t.sentido, longitud: t.longitud }))
        .concat(nuevos.filter((n) => !r.informe.tramos.some((t) => t.id === n.id))) });
  } catch (e) { if (!silencio) HR.toast(esc(e.message), 'err'); }
  finally { E.trayendo = null; }
  if (!E.vivo && document.body.dataset.vista === 'campo') vista();
}
function nuevoTramo() {
  const det = leer(K_DET + E.sel.infId, null); if (!det) return;
  const d = U.abrirModal(`<div class="mh"><h3>Nuevo tramo</h3></div><div class="mb">
    <div class="cp-form">
      <label class="campo"><span>Pozo inicial</span><input id="nt-ini" placeholder="PZ-01" autocomplete="off"></label>
      <label class="campo"><span>Pozo final</span><input id="nt-fin" placeholder="PZ-02" autocomplete="off"></label>
      <label class="campo"><span>Diámetro (pulgadas)</span><input id="nt-dia" inputmode="decimal" placeholder="8"></label>
      <label class="campo"><span>Material</span><input id="nt-mat" placeholder="PVC" autocomplete="off"></label>
      <label class="campo"><span>Sentido de la inspección</span><select id="nt-sen"><option>Aguas abajo</option><option>Aguas arriba</option></select></label>
    </div><p class="ayuda">El tramo se crea en el informe cuando se suban las capturas.</p></div>
    <div class="mf"><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="si">Crear tramo</button></div>`);
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'si') {
      const t = { id: uid('t'), nuevo: true, pozoIni: $('#nt-ini').value.trim(), pozoFin: $('#nt-fin').value.trim(), diametro: U.pn($('#nt-dia').value), material: $('#nt-mat').value.trim(), sentido: $('#nt-sen').value, longitud: null };
      if (!t.pozoIni || !t.pozoFin) { HR.toast('Escriba el pozo inicial y el final.'); return; }
      det.tramos.push(t); guardar(K_DET + det.id, det); E.sel.tramoId = t.id; guardar(K_SEL, E.sel);
    }
    U.cerrarModal(); vista();
  });
}

/* ============================================================ inspección en vivo */
function tramoSel() { const det = leer(K_DET + E.sel.infId, null); return det && det.tramos.find((t) => t.id === E.sel.tramoId); }
async function iniciar() {
  const t = tramoSel(); if (!t) return;
  E.vivo = true; E.codigo = ''; E.grado = 0; E.est = {};
  document.body.classList.add('cp-en-vivo');
  const w = document.createElement('div'); w.id = 'cp-vivo'; w.innerHTML = htmlVivo(t); document.body.appendChild(w);
  try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* nada */ }
  try {
    E.oyente = await R.addListener('estado', (s) => { E.est = s; pintarEstado(); });
    await R.conectar({ ip: RED.ip, puerto: RED.puerto, ipCarrete: RED.ipCarrete, puertoCarrete: RED.puertoCarrete, camaras: RED.camaras.map((c) => c.ip) });
    await abrirVideo();
  } catch (e) { HR.toast('No se pudo iniciar: ' + esc(e.message), 'err', 8000); }
  window.addEventListener('resize', posVideo);
  E.timer = setInterval(async () => { try { E.est = await R.estado(); pintarEstado(); } catch (e) { /* nada */ } }, 1000);
  pintarEstado();
}
function rectVideo() { const b = $('#cp-video').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }
async function abrirVideo() { await R.videoAbrir(Object.assign({ url: `rtsp://${RED.camaras[E.cam].ip}/main` }, rectVideo())); }
let tPos = null;
function posVideo() { clearTimeout(tPos); tPos = setTimeout(() => { if (E.vivo && $('#cp-video')) R.videoPosicion(rectVideo()).catch(() => {}); }, 120); }

function htmlVivo(t) {
  const det = leer(K_DET + E.sel.infId, {});
  return `
  <div class="cp-top"><button class="hb" data-v2="salir" aria-label="Terminar inspección">${ico('atras')}</button>
    <div class="cp-tit"><small>${esc(E.sel.infId)} · ${esc(det.titulo || '')}</small><b>${esc(etq(t))}</b></div>
    <span class="cp-pill" id="cp-p-robot"><i></i>Robot</span><span class="cp-pill" id="cp-p-carrete"><i></i>Carrete</span>
    <span class="cp-rec hide" id="cp-rec"><i></i>REC <b id="cp-rec-t">00:00</b></span></div>
  <div class="cp-cuerpo">
    <div class="cp-vid-w"><div id="cp-video"><div class="cp-vid-msg">Conectando con la cámara…</div></div>
      <div class="cp-osd"><b id="cp-dist">— m</b><span id="cp-incl">INC —</span></div></div>
    <div class="cp-panel">
      <div class="cp-k"><div><small>METRAJE</small><b id="cp-k-dist">—</b></div><div><small>INCLINACIÓN</small><b id="cp-k-incl">—</b></div><div><small>GIRO</small><b id="cp-k-giro">—</b></div></div>
      <div class="cp-lbl">Hallazgo para la próxima foto</div>
      <div class="cp-cods">${RAPIDOS.map((k) => `<button type="button" data-cod="${k}" title="${esc(COD[k] ? COD[k].n : k)}">${k}<small>${esc(COD[k] ? COD[k].n : '')}</small></button>`).join('')}</div>
      <div class="cp-grados">${GRADOS.map((g) => `<button type="button" data-g="${g.g}" title="${esc(g.n)}" style="--g:${g.c}">${g.g || '—'}</button>`).join('')}</div>
      <div class="cp-lbl">Luces</div>
      <label class="cp-rango">Principal<input type="range" min="0" max="100" value="60" data-luz="principal"></label>
      <label class="cp-rango">Secundaria<input type="range" min="0" max="100" value="0" data-luz="secundaria"></label>
      <div class="cp-fila"><button type="button" class="btn sm" data-v2="trasera" aria-pressed="false">Luz trasera</button>
        <button type="button" class="btn sm" data-v2="cero">Metraje a cero</button>
        <button type="button" class="btn sm" data-v2="cam">${esc(RED.camaras[(E.cam + 1) % 2].n)}</button></div>
    </div>
  </div>
  <div class="cp-mandos">
    <div class="cp-joy" id="cp-joy" role="application" aria-label="Joystick: arrastre para avanzar, retroceder o girar"><span class="cp-pomo" id="cp-pomo"></span>
      <small class="a">Adelante</small><small class="b">Atrás</small></div>
    <div class="cp-acc">
      <button type="button" class="cp-b-foto" data-v2="foto" aria-label="Tomar foto">${ico('foto')}<span>Foto</span></button>
      <button type="button" class="cp-b-rec" data-v2="grabar" aria-label="Grabar video"><i></i><span id="cp-rec-l">Grabar</span></button>
    </div>
    <div class="cp-campad" aria-label="Cámara">
      <button type="button" data-cam="arriba" aria-label="Cámara arriba">▲</button>
      <button type="button" data-cam="izquierda" aria-label="Cámara a la izquierda">◀</button>
      <button type="button" data-cam="centrar" aria-label="Centrar cámara">●</button>
      <button type="button" data-cam="derecha" aria-label="Cámara a la derecha">▶</button>
      <button type="button" data-cam="abajo" aria-label="Cámara abajo">▼</button>
    </div>
  </div>`;
}
function pintarEstado() {
  if (!E.vivo) return;
  const s = E.est || {};
  const p = (id, ok, txt) => { const el = $(id); if (el) { el.className = 'cp-pill ' + (ok ? 'ok' : 'off'); el.lastChild.textContent = txt; } };
  p('#cp-p-robot', s.sesion, s.sesion ? 'Robot conectado' : (s.conectado ? 'Robot: iniciando…' : 'Robot sin conexión'));
  p('#cp-p-carrete', s.carrete, s.carrete ? 'Carrete' : 'Carrete sin conexión');
  const d = s.metraje, i = s.inclinacion;
  if ($('#cp-dist')) { $('#cp-dist').textContent = metros(d); $('#cp-incl').textContent = 'INC ' + grados(i); }
  if ($('#cp-k-dist')) { $('#cp-k-dist').textContent = metros(d); $('#cp-k-incl').textContent = grados(i); $('#cp-k-giro').textContent = grados(s.giro); }
  const msg = $('#cp-video .cp-vid-msg'); if (msg) msg.classList.toggle('hide', !!s.video);
  const rec = $('#cp-rec'); if (rec) { rec.classList.toggle('hide', !E.grab); if (E.grab) $('#cp-rec-t').textContent = HR.fmtT(s.segundos || 0); }
}

async function salirVivo() {
  if (!E.vivo) return;
  if (E.grab && !(await confirmar('Hay un video grabando', 'Al terminar la inspección se detiene y se guarda el video.', 'Terminar'))) return;
  if (E.grab) await detenerGrabacion();
  E.vivo = false; clearInterval(E.timer); window.removeEventListener('resize', posVideo);
  try { await R.parar(); } catch (e) { /* nada */ }
  try { await R.videoCerrar(); } catch (e) { /* nada */ }
  try { await R.desconectar(); } catch (e) { /* nada */ }
  try { if (E.oyente) E.oyente.remove(); } catch (e) { /* nada */ }
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* nada */ }
  const w = $('#cp-vivo'); if (w) w.remove(); document.body.classList.remove('cp-en-vivo');
  vista(); setTimeout(sincronizar, 1500);
}

/* ------------------------------------------------------------ capturas */
function nuevoItem(extra) {
  const t = tramoSel(), s = E.est || {};
  return Object.assign({ id: uid('o'), infId: E.sel.infId, tramoId: t.id, tramoEtq: etq(t), tramoNuevo: t.nuevo ? t : null, fecha: ahora(), estado: 'pendiente',
    dist: s.metraje != null ? Math.round(s.metraje * 100) / 100 : null, incl: s.inclinacion != null ? Math.round(s.inclinacion * 10) / 10 : null }, extra);
}
async function foto() {
  const t = tramoSel(), s = E.est || {};
  const it = nuevoItem({ tipo: 'foto', codigo: E.codigo, grado: E.grado });
  if (E.grab) { it.videoRef = E.grab.id; it.tiempo = Math.round((s.segundos || 0) * 10) / 10; }
  const sello = ['HYDRO-ROV · ' + E.sel.infId + ' · ' + etq(t) + (E.codigo ? ' · ' + E.codigo + (E.grado ? ' G' + E.grado : '') : ''),
    metros(it.dist) + '  INC ' + grados(it.incl) + '  ' + fHora(it.fecha)];
  try {
    const r = await R.foto({ nombre: it.id + '.jpg', sello });
    it.ruta = r.ruta; it.bytes = r.bytes;
    const c = cola(); c.push(it); if (!ponerCola(c)) return;
    destello();
    HR.toast(`Foto guardada · ${esc(metros(it.dist))}${it.codigo ? ' · ' + esc(it.codigo) : ''}${it.grado ? ' G' + it.grado : ''}`, 'ok', 2500);
    E.codigo = ''; E.grado = 0; marcarSel();
  } catch (e) { HR.toast(esc(e.message), 'err'); }
}
function destello() { const v = $('#cp-video'); if (!v) return; v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash'); }
async function grabar() {
  if (E.grab) return detenerGrabacion();
  const it = nuevoItem({ tipo: 'video' });
  try {
    const r = await R.grabarIniciar({ nombre: it.id + '.mp4' });
    it.ruta = r.ruta; it.distIni = it.dist; E.grab = it;
    $('#cp-rec-l').textContent = 'Detener'; $('.cp-b-rec').classList.add('on'); pintarEstado();
  } catch (e) { HR.toast(esc(e.message), 'err'); }
}
async function detenerGrabacion() {
  const it = E.grab; if (!it) return; E.grab = null;
  try {
    const r = await R.grabarDetener();
    it.segundos = r.segundos; it.bytes = r.bytes; const s = E.est || {};
    it.distFin = s.metraje != null ? Math.round(s.metraje * 100) / 100 : null;
    if (!r.bytes) { HR.toast('El video quedó vacío: revise que la cámara se vea antes de grabar.', 'err', 8000); return; }
    const c = cola(); c.push(it); ponerCola(c);
    HR.toast(`Video guardado · ${Math.round(it.segundos)} s`, 'ok');
  } catch (e) { HR.toast(esc(e.message), 'err'); }
  finally { const l = $('#cp-rec-l'); if (l) { l.textContent = 'Grabar'; $('.cp-b-rec').classList.remove('on'); } pintarEstado(); }
}
function marcarSel() {
  $$('#cp-vivo [data-cod]').forEach((b) => b.classList.toggle('on', b.dataset.cod === E.codigo));
  $$('#cp-vivo [data-g]').forEach((b) => b.classList.toggle('on', Number(b.dataset.g) === E.grado));
}

/* ------------------------------------------------------------ joystick y mandos */
function joystick() {
  const z = $('#cp-joy'), p = $('#cp-pomo'); if (!z) return;
  let id = null, ult = '';
  const mandar = (dir, vel) => { const k = dir + vel; if (k === ult) return; ult = k; (dir ? R.mover({ dir, vel }) : R.parar()).catch(() => {}); };
  const mover = (e) => {
    const b = z.getBoundingClientRect(), r = b.width / 2;
    let dx = (e.clientX - b.left - r) / r, dy = (e.clientY - b.top - r) / r; const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    p.style.transform = `translate(${dx * r * 0.62}px, ${dy * r * 0.62}px)`;
    const mm = Math.min(1, m);
    if (mm < 0.2) return mandar('', 0);
    const dir = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'adelante' : 'atras') : (dx < 0 ? 'izquierda' : 'derecha');
    mandar(dir, mm < 0.5 ? 0 : mm < 0.82 ? 1 : 2);
  };
  const soltar = () => { id = null; p.style.transform = ''; mandar('', 0); };
  z.addEventListener('pointerdown', (e) => { id = e.pointerId; z.setPointerCapture(id); mover(e); });
  z.addEventListener('pointermove', (e) => { if (e.pointerId === id) mover(e); });
  z.addEventListener('pointerup', soltar); z.addEventListener('pointercancel', soltar); z.addEventListener('lostpointercapture', () => { if (id != null) soltar(); });
}
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('#cp-vivo [data-cam]'); if (!b) return;
  e.preventDefault(); R.camara({ accion: b.dataset.cam }).catch(() => {});
  const fin = () => { if (b.dataset.cam !== 'centrar') R.camara({ accion: 'parar' }).catch(() => {}); document.removeEventListener('pointerup', fin); document.removeEventListener('pointercancel', fin); };
  document.addEventListener('pointerup', fin); document.addEventListener('pointercancel', fin);
});
document.addEventListener('input', (e) => { const r = e.target.closest('#cp-vivo [data-luz]'); if (r) { clearTimeout(r._t); r._t = setTimeout(() => R.luz({ canal: r.dataset.luz, valor: Number(r.value) }).catch(() => {}), 80); } });

document.addEventListener('click', async (e) => {
  const v = e.target.closest('#v-campo [data-cp]');
  if (v) {
    const a = v.dataset.cp;
    if (a === 'actualizar') return actualizarLista();
    if (a === 'tramo-nuevo') return nuevoTramo();
    if (a === 'iniciar') { await iniciar(); joystick(); marcarSel(); return; }
    if (a === 'subir') return sincronizar(true);
    if (a === 'limpiar') { ponerCola(cola().filter((x) => x.estado !== 'subido')); return vista(); }
    if (a === 'nuevo') { e.preventDefault(); location.hash = ''; setTimeout(() => $('#side a[data-v="nuevo"]') && $('#side a[data-v="nuevo"]').click(), 50); return; }
  }
  const tr = e.target.closest('#v-campo [data-tramo]');
  if (tr) { E.sel.tramoId = tr.dataset.tramo; guardar(K_SEL, E.sel); return vista(); }
  const w = e.target.closest('#cp-vivo [data-v2]');
  if (w) {
    const a = w.dataset.v2;
    if (a === 'salir') return salirVivo();
    if (a === 'foto') return foto();
    if (a === 'grabar') return grabar();
    if (a === 'cero') { if (await confirmar('Metraje a cero', 'El contador del carrete vuelve a 0,00 m. Hágalo con la cámara en la boca del tramo.', 'Poner en cero')) R.borrarMetraje().catch(() => {}); return; }
    if (a === 'trasera') { const on = w.getAttribute('aria-pressed') !== 'true'; w.setAttribute('aria-pressed', String(on)); w.classList.toggle('on', on); R.luz({ canal: 'trasera', valor: on ? 1 : 0 }).catch(() => {}); return; }
    if (a === 'cam') { E.cam = (E.cam + 1) % RED.camaras.length; w.textContent = RED.camaras[(E.cam + 1) % RED.camaras.length].n; abrirVideo().catch((er) => HR.toast(esc(er.message), 'err')); return; }
  }
  const c = e.target.closest('#cp-vivo [data-cod]'); if (c) { E.codigo = E.codigo === c.dataset.cod ? '' : c.dataset.cod; return marcarSel(); }
  const g = e.target.closest('#cp-vivo [data-g]'); if (g) { E.grado = Number(g.dataset.g); return marcarSel(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'cp-inf') { E.sel = { infId: e.target.value || null, tramoId: null }; guardar(K_SEL, E.sel); vista(); }
});

/* ============================================================ subida a Drive cuando hay señal */
function actualizarItem(id, cambios) { const c = cola(), x = c.find((y) => y.id === id); if (x) { Object.assign(x, cambios); ponerCola(c); } return x; }
async function b64De(ruta, inicio, largo) { const r = await R.leer({ ruta, inicio, largo }); return r; }
async function subirFoto(x) {
  const r = await b64De(x.ruta, 0, 12 * 1024 * 1024);
  const nombre = (x.infId + ' ' + x.tramoEtq + ' ' + (x.codigo || 'obs') + ' ' + nf(x.dist == null ? 0 : x.dist, 2) + 'm').replace(/[→]/g, '-');
  const s = await HR.apiOk('subirFoto', { id: x.infId, b64: 'data:image/jpeg;base64,' + r.b64, nombre }, { fondo: true, timeout: 120000 });
  return s.fileId;
}
async function subirVideo(x) {
  const nombre = (x.infId + ' ' + x.tramoEtq + ' campo ' + x.fecha.slice(0, 16).replace(/[T:]/g, '-') + '.mp4').replace(/[→]/g, '-').replace(/\s+/g, ' ');
  const ini = await HR.apiOk('videoIniciar', { id: x.infId, nombre, tamano: x.bytes, mime: 'video/mp4', tramo: x.tramoEtq }, { fondo: true });
  let off = 0, fallos = 0, fin = null;
  while (!fin) {
    try {
      const t = await b64De(x.ruta, off, ini.trozo);
      const rr = await HR.apiOk('videoTrozo', { subida: ini.subida, inicio: off, b64: t.b64 }, { fondo: true, timeout: 240000 });
      fallos = 0; if (rr.fin) fin = rr; else off = rr.siguiente;
    } catch (e) {
      if (/expir/i.test(e.message) || ++fallos > 6) throw e;
      await sleep(1500 * fallos);
      try { const q = await HR.apiOk('videoTrozo', { subida: ini.subida, consultar: true }, { fondo: true }); if (q.fin) fin = q; else off = q.siguiente; } catch (e2) { /* se reintenta */ }
    }
    actualizarItem(x.id, { p: fin ? 1 : off / x.bytes }); if (document.body.dataset.vista === 'campo' && !E.vivo) refrescarFila(x.id);
  }
  return { id: fin.fileId, nombre, tamano: x.bytes, subido: ahora(), campo: true };
}
function refrescarFila(id) { const el = $(`#v-campo [data-it="${id}"]`), x = cola().find((y) => y.id === id); if (el && x) el.outerHTML = filaCola(x); }

/* Pasa al informe las capturas ya subidas: crea el tramo si es nuevo, agrega los hallazgos con foto y el video. */
async function pasarAlInforme(infId, items) {
  for (let i = 0; i < 4; i++) {
    const r = await HR.apiOk('obtener', { id: infId }, { fondo: true }); const inf = r.informe;
    items.forEach((x) => {
      let t = inf.tramos.find((y) => y.id === x.tramoId);
      if (!t) {
        const n = x.tramoNuevo || {};
        t = { id: x.tramoId, pozoIni: n.pozoIni || '', pozoFin: n.pozoFin || '', sentido: n.sentido || 'Aguas abajo', red: 'Sanitaria', material: n.material || '', diametro: n.diametro || null,
          longitud: null, inspeccionada: null, profIni: null, profFin: null, fecha: (x.fecha || '').slice(0, 10) || hoy(), condicion: '', ubicacion: '', cIni: null, cFin: null,
          finAnticipado: '', conclusion: '', recomendacion: '', video: null, obs: [] };
        inf.tramos.push(t);
      }
      t.obs = t.obs || [];
      if (x.tipo === 'foto' && !t.obs.some((o) => o.id === x.id)) {
        const conVideo = x.videoRef && t.video && t.video.ref === x.videoRef;
        t.obs.push({ id: x.id, dist: x.dist, tiempo: conVideo ? x.tiempo : null, codigo: x.codigo || '', desc: '', hIni: '', hFin: '', grado: x.grado || 0, continuo: false, distFin: null,
          foto: { id: x.fileId }, campo: { fecha: x.fecha, inclinacion: x.incl, videoRef: x.videoRef || null, tiempo: x.tiempo == null ? null : x.tiempo } });
      }
      if (x.tipo === 'video') {
        const v = Object.assign({}, x.video, { ref: x.id, distIni: x.distIni, distFin: x.distFin, segundos: x.segundos });
        if (!t.video || !t.video.id) {
          t.video = v;
          t.obs.forEach((o) => { if (o.campo && o.campo.videoRef === x.id && o.campo.tiempo != null) o.tiempo = o.campo.tiempo; });
        } else if (t.video.id !== v.id) { t.videosCampo = (t.videosCampo || []).filter((y) => y.id !== v.id).concat([v]); }
      }
    });
    const g = await HR.api('guardar', { informe: inf }, { fondo: true });
    if (g.ok) return true;
    if (g.codigo !== 'CONFLICTO') throw new Error(g.error || 'No se pudo guardar el informe.');
    await sleep(1500 * (i + 1));
  }
  throw new Error('El informe está siendo editado por otra persona; se reintenta luego.');
}

async function sincronizar(manual) {
  if (!NATIVO || E.sync || E.vivo || !S.token) return;
  if (!navigator.onLine) { if (manual) HR.toast('Sin señal: las capturas siguen guardadas en el equipo.'); return; }
  const pend = cola().filter((x) => x.estado !== 'subido');
  if (!pend.length) return;
  E.sync = true; if (document.body.dataset.vista === 'campo') vista();
  let hechas = 0, fallas = 0;
  try {
    // fotos primero, después los videos (más pesados), y al final se pasan al informe agrupados
    for (const x of pend.slice().sort((a, b) => (a.tipo === 'video') - (b.tipo === 'video'))) {
      if (x.fileId || (x.video && x.video.id)) continue;
      try {
        actualizarItem(x.id, { estado: 'subiendo', p: 0 }); if (document.body.dataset.vista === 'campo') refrescarFila(x.id);
        if (x.tipo === 'foto') actualizarItem(x.id, { fileId: await subirFoto(x) });
        else actualizarItem(x.id, { video: await subirVideo(x) });
      } catch (e) {
        fallas++; actualizarItem(x.id, { estado: 'error', error: e.message });
        if (/sesión|NO_AUTH|ingrese/i.test(e.message)) break;
      }
    }
    const listos = cola().filter((x) => x.estado !== 'subido' && (x.fileId || (x.video && x.video.id)));
    const porInf = {}; listos.forEach((x) => { (porInf[x.infId] = porInf[x.infId] || []).push(x); });
    for (const infId of Object.keys(porInf)) {
      try {
        await pasarAlInforme(infId, porInf[infId]);
        for (const x of porInf[infId]) { actualizarItem(x.id, { estado: 'subido', p: null, error: null }); hechas++; try { await R.borrar({ ruta: x.ruta }); } catch (e) { /* nada */ } }
        traerDetalle(infId, true);
      } catch (e) { fallas++; porInf[infId].forEach((x) => actualizarItem(x.id, { estado: 'error', error: e.message })); }
    }
    if (hechas) HR.toast(`${hechas} captura${hechas > 1 ? 's' : ''} de campo ya está${hechas > 1 ? 'n' : ''} en el informe.`, 'ok', 6000);
    else if (manual && fallas) HR.toast('No se pudo subir todo. Se reintentará cuando haya mejor señal.', 'err');
  } finally {
    E.sync = false; E.ultimoSync = Date.now();
    if (document.body.dataset.vista === 'campo' && !E.vivo) vista();
  }
}

/* ============================================================ arranque del módulo */
window.addEventListener('online', () => { E.enLinea = true; if (document.body.dataset.vista === 'campo' && !E.vivo) vista(); setTimeout(sincronizar, 3000); });
window.addEventListener('offline', () => { E.enLinea = false; if (document.body.dataset.vista === 'campo' && !E.vivo) vista(); });
window.addEventListener('hashchange', () => { if (E.vivo && location.hash !== '#campo') salirVivo(); });
if (NATIVO) setInterval(() => { E.enLinea = navigator.onLine; sincronizar(); }, 30000);
HR.campo = { pendientes: () => cola().filter((x) => x.estado !== 'subido').length, sincronizar };
window.HRMod.campo = () => { E.enLinea = navigator.onLine; vista(); if (NATIVO && E.enLinea) { if (!leer(K_LISTA, []).length) actualizarLista(); setTimeout(sincronizar, 1500); } };
})();
