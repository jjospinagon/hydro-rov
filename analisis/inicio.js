/* HYDRO-ROV · Análisis — Inicio: mapa de trabajos (1.13.2)
   La pantalla de entrada. En un solo mapa: las inspecciones (informes con ubicación, con sus tramos) y los trabajos y
   visitas de la agenda que tienen punto. Al lado, la lista; tocar un elemento lleva el mapa hasta él. */
(() => {
'use strict';
const HR = window.HR, U = HR.ui;
const { $, $$, ico, hoy } = U;
const esc = HR.esc;
/* por ahora los trabajos son solo en Colombia: el mapa abre mostrando el país completo */
const COLOMBIA = [[-4.25, -79.05], [12.5, -66.85]];
const N = { capas: { insp: true, trab: true, vis: true }, eventos: [], mapa: null, grupos: null, marcas: {}, cargando: null };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fC = (s) => { if (!s) return ''; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return d + ' ' + MESES[m - 1] + ' ' + y; };
const nf = (n, d = 0) => Number(n || 0).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
const ESTADO_INF = { BORRADOR: 'Borrador', REVISION: 'En revisión', EMITIDO: 'Emitido' };
const ESTADO_EV = { PROGRAMADO: 'Por aprobar', CONFIRMADO: 'Aprobado', REALIZADO: 'Realizado', CANCELADO: 'Cancelado' };

function elementos() {
  const S = HR.S, L = [];
  (S.informes || []).forEach((x) => L.push({ k: 'insp', id: x.id, t: x.titulo || x.id, sub: [x.cliente, x.municipio].filter(Boolean).join(' · '), f: x.fecha || x.actualizado || '',
    lat: x.lat, lng: x.lon, x, est: ESTADO_INF[x.estado] || x.estado, muestra: !!x.muestra }));
  N.eventos.filter((v) => v.estado !== 'CANCELADO').forEach((v) => L.push({ k: v.tipo === 'TRABAJO' ? 'trab' : 'vis', id: v.id, t: v.cliente || v.titulo, sub: v.titulo + (v.lugar ? ' · ' + v.lugar : ''),
    f: v.inicio, lat: v.lat, lng: v.lng, v, est: v.fin < hoy() && v.estado !== 'REALIZADO' ? 'Pasado' : ESTADO_EV[v.estado] || v.estado }));
  return L;
}
const NOMBRE = { insp: 'Inspecciones', trab: 'Trabajos agendados', vis: 'Visitas previas' };

async function inicio() {
  const V = $('#v-inicio');
  const lector = HR.S.user && HR.S.user.rol === 'LECTOR';
  V.innerHTML = `<div class="cab"><div><h1 class="t">Mapa de trabajos</h1><p>Inspecciones realizadas, trabajos y visitas de la agenda de HYDRO-ROV en un solo mapa.</p></div>
      <div class="cab-acc">${lector ? '' : `<button class="btn pri" data-accion="nuevo">${ico('mas')}Nuevo informe</button>`}<a class="btn" href="#informes">${ico('doc')}Informes</a><a class="btn" href="#agenda">${ico('cal')}Agenda</a></div></div>
    <div class="in-k" id="in-k"></div>
    <div class="in-f" id="in-f" role="group" aria-label="Qué mostrar en el mapa"><button type="button" class="chip" data-encuadre="col">${ico('mapa')}Toda Colombia</button><button type="button" class="chip" data-encuadre="trab">${ico('gps')}Acercar a los trabajos</button>${Object.keys(NOMBRE).map((k) => `<button type="button" class="chip in-c ${k}${N.capas[k] ? ' on' : ''}" data-capa="${k}" aria-pressed="${N.capas[k]}"><i></i>${NOMBRE[k]}<b id="in-n-${k}"></b></button>`).join('')}</div>
    <div class="in-lay"><div class="in-mapa" id="in-mapa"><div class="vacio"><div class="spin" style="margin:0 auto"></div></div></div><aside class="in-lista" id="in-lista"></aside></div>`;
  N.mapa = null;
  await cargarDatos();
  pintar();
}
async function cargarDatos() {
  if (N.cargando) return N.cargando;
  N.cargando = Promise.all([
    HR.apiOk('listar').then((r) => { HR.S.informes = r.informes; }).catch(() => {}),
    HR.apiOk('agenda').then((r) => { N.eventos = r.eventos || []; }).catch(() => {})
  ]).finally(() => { N.cargando = null; });
  return N.cargando;
}
function pintar() {
  if (!$('#in-mapa')) return;
  const L = elementos(), conPunto = L.filter((e) => e.lat != null && e.lng != null), h = hoy();
  const insp = (HR.S.informes || []).filter((x) => !x.muestra), ml = insp.reduce((a, x) => a + (Number(x.ml) || 0), 0);
  const trab = N.eventos.filter((v) => v.tipo === 'TRABAJO' && v.estado !== 'CANCELADO');
  const prox = N.eventos.filter((v) => v.estado !== 'CANCELADO' && v.fin >= h).sort((a, b) => (a.inicio < b.inicio ? -1 : 1))[0];
  $('#in-k').innerHTML = [
    ['Inspecciones', insp.length, insp.filter((x) => x.lat != null).length + ' con ubicación'],
    ['Metros inspeccionados', nf(ml, ml >= 1000 ? 0 : 1) + '<small> m</small>', 'de tubería recorrida'],
    ['Trabajos', trab.filter((v) => v.fin < h || v.estado === 'REALIZADO').length + '<small> hechos</small>', trab.filter((v) => v.fin >= h && v.estado !== 'REALIZADO').length + ' próximos'],
    ['Próximo en agenda', prox ? esc(fC(prox.inicio)) : '—', prox ? esc(prox.cliente || prox.titulo) : 'nada agendado']
  ].map(([l, v, s]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
  Object.keys(NOMBRE).forEach((k) => { const el = $('#in-n-' + k); if (el) el.textContent = conPunto.filter((e) => e.k === k).length; });
  pintarLista(L);
  pintarMapa(conPunto);
}
function pintarLista(L) {
  const box = $('#in-lista'); if (!box) return;
  const grupo = (k) => {
    const G = L.filter((e) => e.k === k && N.capas[k]).sort((a, b) => (a.f < b.f ? 1 : -1));
    if (!G.length) return '';
    return `<div class="in-g"><div class="in-gt"><i class="in-dot ${k}"></i>${NOMBRE[k]} <small>${G.length}</small></div>${G.map((e) => `<button type="button" class="in-it${e.lat == null ? ' sin' : ''}" data-ir="${esc(e.k + ':' + e.id)}">
        <b>${esc(e.t)}</b><small>${esc(e.f ? fC(e.f) : '')}${e.est ? ' · ' + esc(e.est) : ''}${e.muestra ? ' · muestra' : ''}</small>${e.lat == null ? '<small class="in-sinp">sin ubicación</small>' : ''}</button>`).join('')}</div>`;
  };
  const html = Object.keys(NOMBRE).map(grupo).join('');
  box.innerHTML = html || '<div class="vacio"><h3>Nada que mostrar</h3><p>Active una capa arriba, o cree un informe o un evento con ubicación.</p></div>';
}
function icono(k) {
  return L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -10], html: `<span class="in-mk ${k}"></span>` });
}
function popup(e) {
  if (e.k === 'insp') {
    const x = e.x;
    return `<div class="pop"><div class="mono" style="color:#137a99;font-size:11px">${esc(x.id)} · ${esc(e.est)}${e.muestra ? ' · muestra' : ''}</div><b>${esc(x.titulo)}</b><div style="color:#4f5a68">${esc(e.sub)}</div>
      <div style="margin:6px 0">${x.tramos || 0} tramos · <b>${nf(x.ml || 0, 1)} m</b> · ${x.obs || 0} hallazgos</div><a href="#informe/${encodeURIComponent(x.id)}" class="btn xs pri" style="text-decoration:none">Abrir informe</a></div>`;
  }
  const v = e.v;
  return `<div class="pop"><div class="mono" style="color:${e.k === 'trab' ? '#b84a12' : '#137a99'};font-size:11px">${e.k === 'trab' ? 'Trabajo' : 'Visita previa'} · ${esc(e.est)}</div><b>${esc(v.cliente || v.titulo)}</b><div style="color:#4f5a68">${esc(v.titulo)}</div>
    <div style="margin:6px 0">${esc(fC(v.inicio))}${v.fin && v.fin !== v.inicio ? ' → ' + esc(fC(v.fin)) : ''}${v.hora ? ' · ' + esc(v.hora) : ''}${v.lugar ? '<br>' + esc(v.lugar) : ''}</div><a href="#agenda" class="btn xs pri" style="text-decoration:none">Ver en la agenda</a></div>`;
}
async function pintarMapa(P) {
  const box = $('#in-mapa'); if (!box) return;
  try { await U.cargarLeaflet(); } catch (err) { box.innerHTML = '<div class="vacio">' + esc(err.message) + '</div>'; return; }
  if (!document.body.contains(box)) return;
  if (!N.mapa || !document.body.contains(N.mapa.getContainer())) {
    box.innerHTML = '';
    N.mapa = L.map(box, { zoomControl: true, minZoom: 4, maxBounds: [[-12, -88], [20, -58]], maxBoundsViscosity: 0.8 });
    N.mapa.fitBounds(COLOMBIA); N.encuadrado = false;
    U.capaOSM(N.mapa);
    N.grupos = { insp: L.layerGroup(), trab: L.layerGroup(), vis: L.layerGroup() };
  }
  const M = N.mapa; N.marcas = {};
  Object.entries(N.grupos).forEach(([k, g]) => { g.clearLayers(); if (N.capas[k]) g.addTo(M); else M.removeLayer(g); });
  const lim = [];
  P.forEach((e) => {
    if (!N.capas[e.k]) return;
    const g = N.grupos[e.k];
    if (e.k === 'insp') {
      (e.x.lin || []).forEach((l) => { L.polyline([[l[0], l[1]], [l[2], l[3]]], { color: '#36B5D6', weight: 5, opacity: 0.95 }).addTo(g); lim.push([l[0], l[1]], [l[2], l[3]]); });
      N.marcas['insp:' + e.id] = L.marker([e.lat, e.lng], { icon: U.pinHR(e.x.gradoMax), title: e.id, zIndexOffset: 500 }).bindPopup(popup(e), { minWidth: 220 }).addTo(g);
    } else N.marcas[e.k + ':' + e.id] = L.marker([e.lat, e.lng], { icon: icono(e.k), title: e.t }).bindPopup(popup(e), { minWidth: 210 }).addTo(g);
    lim.push([e.lat, e.lng]);
  });
  setTimeout(() => { M.invalidateSize(); if (!N.encuadrado) { M.fitBounds(COLOMBIA, { padding: [8, 8] }); N.encuadrado = true; } }, 60);
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#v-inicio')) return;
  const c = e.target.closest('[data-capa]');
  if (c) { const k = c.dataset.capa; N.capas[k] = !N.capas[k]; c.classList.toggle('on', N.capas[k]); c.setAttribute('aria-pressed', N.capas[k]); pintar(); return; }
  const en = e.target.closest('[data-encuadre]');
  if (en && N.mapa) {
    if (en.dataset.encuadre === 'col') N.mapa.flyToBounds(COLOMBIA, { padding: [8, 8], duration: 0.6 });
    else { const P = Object.values(N.marcas).map((m) => m.getLatLng()); if (!P.length) HR.toast('Aún no hay trabajos con ubicación.'); else if (P.length === 1) N.mapa.flyTo(P[0], 15, { duration: 0.6 }); else N.mapa.flyToBounds(P, { padding: [40, 40], maxZoom: 16, duration: 0.6 }); }
    return;
  }
  const it = e.target.closest('[data-ir]');
  if (it) {
    const m = N.marcas[it.dataset.ir];
    if (!m) { HR.toast(it.dataset.ir.startsWith('insp') ? 'Ese informe no tiene ubicación: póngala en «Datos generales».' : 'Ese evento no tiene punto: póngalo en la agenda.'); return; }
    if (matchMedia('(max-width:900px)').matches) $('#in-mapa').scrollIntoView({ behavior: 'smooth', block: 'center' });
    N.mapa.flyTo(m.getLatLng(), Math.max(N.mapa.getZoom(), 16), { duration: 0.6 }); setTimeout(() => m.openPopup(), 650);
  }
});
/* el mapa se reacomoda cuando el menú lateral se oculta o se fija */
addEventListener('resize', () => { if (N.mapa && document.body.contains(N.mapa.getContainer())) N.mapa.invalidateSize(); });

window.HRMod = window.HRMod || {};
Object.assign(window.HRMod, { inicio });
HR.inicio = { mapa: () => N.mapa };   /* para diagnóstico y pruebas */
})();
