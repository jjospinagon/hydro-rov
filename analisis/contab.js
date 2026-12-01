/* HYDRO-ROV · Análisis — módulo Contabilidad (gerencial)
   Ingresos (facturas o cuentas de cobro emitidas, con las retenciones que practica el cliente y sus recaudos), gastos
   (con soporte en foto o PDF, o sin soporte cuando toque), cuentas (bancos, caja, tarjeta y el «bolsillo» de cada socio
   para lo que paguen de su dinero), movimientos de tesorería (aportes, préstamos, transferencias, reembolsos, retiros),
   cartera, cuentas por pagar, estado de resultados, resultado por trabajo, Régimen Simple e IVA por bimestre,
   presupuesto, activos con depreciación y exportación a Excel para el contador. Solo para los creadores.
   Los valores calculados aquí son de gestión: la contabilidad oficial y las declaraciones las firma el contador. */
'use strict';
(function () {
const HR = window.HR, U = HR.ui;
const { $, $$, ico, hoy, abrirModal, cerrarModal, confirmar } = U;
const esc = HR.esc;
window.HRMod = window.HRMod || {};
const K = { cfg: {}, cuentas: [], docs: [], movs: [], cargado: false, tab: 'resumen', modo: 'mes', mes: hoy().slice(0, 7), anio: hoy().slice(0, 4),
  q: '', fIng: '', fGas: '', fCat: '', cuenta: '', inf: 'resultados' };

/* ============================================================ catálogos */
const CATS_G = [
  ['Transporte y combustible', 'COSTO'], ['Peajes y parqueaderos', 'COSTO'], ['Viáticos (alimentación y hospedaje)', 'COSTO'], ['Personal de campo y auxiliares', 'COSTO'],
  ['Subcontratos (limpieza, destaponamiento)', 'COSTO'], ['Alquiler de equipos', 'COSTO'], ['Mantenimiento y repuestos del equipo', 'COSTO'], ['Insumos y materiales', 'COSTO'],
  ['Dotación y seguridad industrial', 'COSTO'],
  ['Nómina y seguridad social', 'ADMIN'], ['Honorarios (contador, abogado)', 'ADMIN'], ['Software y suscripciones', 'ADMIN'], ['Telefonía e internet', 'ADMIN'],
  ['Publicidad, web y dominio', 'ADMIN'], ['Papelería y oficina', 'ADMIN'], ['Arriendo', 'ADMIN'], ['Servicios públicos', 'ADMIN'], ['Seguros y pólizas', 'ADMIN'],
  ['Cámara de Comercio, RUP y trámites', 'ADMIN'], ['Capacitación', 'ADMIN'], ['Otros gastos', 'ADMIN'],
  ['Gastos bancarios y 4x1000', 'FINANCIERO'], ['Intereses de préstamos', 'FINANCIERO'],
  ['Impuestos (Simple, ICA, estampillas, otros)', 'IMPUESTO'],
  ['Compra de equipos y activos', 'ACTIVO']];
const GRUPOS = { COSTO: 'Costos directos de operación', ADMIN: 'Gastos de administración y ventas', FINANCIERO: 'Gastos financieros', IMPUESTO: 'Impuestos', ACTIVO: 'Inversión en equipos y activos' };
const CATS_I = ['Inspección CCTV', 'Visita técnica y diagnóstico', 'Limpieza y destaponamiento', 'Alquiler de equipo', 'Consultoría e informes', 'Otros ingresos'];
const CU_TIPOS = { BANCO: 'Cuenta bancaria', CAJA: 'Caja (efectivo)', BILLETERA: 'Billetera digital (Nequi, Daviplata)', TARJETA: 'Tarjeta de crédito', SOCIO: 'Bolsillo de un socio' };
const MV = { APORTE: ['Aporte de socios', 1], PRESTAMO: ['Préstamo recibido', 1], ABONO_PRESTAMO: ['Abono a préstamo', -1], TRANSFERENCIA: ['Transferencia entre cuentas', 0],
  REEMBOLSO: ['Reembolso a un socio', 0], RETIRO: ['Retiro o utilidades a socios', -1], INGRESO_OTRO: ['Otro ingreso (rendimientos, devoluciones)', 1], EGRESO_OTRO: ['Otro egreso', -1] };
const SOP = { FACTURA_ELECTRONICA: 'Factura electrónica', DOCUMENTO_SOPORTE: 'Documento soporte (no obligado a facturar)', CUENTA_COBRO: 'Cuenta de cobro', RECIBO: 'Recibo de caja o pago', TIQUETE: 'Tiquete POS', OTRO: 'Otro' };
const EST = { PENDIENTE: 'Pendiente', PARCIAL: 'Abonado', VENCIDO: 'Vencido', PAGADO: 'Pagado', SOCIO: 'Préstamo de socio', ANULADO: 'Anulado' };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const catsG = () => CATS_G.concat((K.cfg.catsGasto || []).map((c) => [c.n, c.g]));
const catsI = () => CATS_I.concat(K.cfg.catsIngreso || []);
const grupoDe = (cat) => { const c = catsG().find((x) => x[0] === cat); return c ? c[1] : 'ADMIN'; };

/* ============================================================ números y fechas */
const miles = (n) => String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pesos = (n) => (Number(n) < -0.5 ? '−$' : '$') + miles(n);
/* valor con centavos para los campos: la parte entera se trunca (no se redondea), si no 69.663,86 se mostraba 69.664,86 */
const milesC = (n) => { const c = Math.round(Math.abs(Number(n) || 0) * 100), e = Math.floor(c / 100), f = c % 100; return String(e).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + String(f).padStart(2, '0') : ''); };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
/* lee "1.234.567", "1234567,5", "$ 1.200" */
function num(s) {
  let t = String(s == null ? '' : s).replace(/[^\d,.-]/g, '');
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = Number(t); return isFinite(n) ? n : 0;
}
const D = (s) => new Date(s + 'T12:00:00');
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const masDias = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const fC = (s) => { if (!s) return ''; const d = D(s); return d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); };
const mesTxt = (m) => { const [y, k] = m.split('-').map(Number); return MESES[k - 1].replace(/^./, (x) => x.toUpperCase()) + ' ' + y; };
const sumMes = (m, n) => { const [y, k] = m.split('-').map(Number), d = new Date(y, k - 1 + n, 15); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const finMes = (m) => masDias(sumMes(m, 1) + '-01', -1);
const sinTilde = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ============================================================ período */
function rango() {
  if (K.fijo) return [K.fijo.a, K.fijo.b];
  if (K.modo === 'mes') return [K.mes + '-01', finMes(K.mes)];
  if (K.modo === 'anio') return [K.anio + '-01-01', K.anio + '-12-31'];
  return ['0000-01-01', '9999-12-31'];
}
const enPer = (f) => { const [a, b] = rango(); return f >= a && f <= b; };
const perTxt = () => (K.fijo ? K.fijo.txt : K.modo === 'mes' ? mesTxt(K.mes) : K.modo === 'anio' ? 'Año ' + K.anio : 'Todo el historial');
const mesesPer = () => (K.fijo ? Math.max(1, mesesEntre(K.fijo.a, K.fijo.b)) : K.modo === 'mes' ? 1 : K.modo === 'anio' ? 12 : Math.max(1, mesesEntre(primeraFecha(), hoy())));
const primeraFecha = () => [...K.docs.map((d) => d.fecha), ...K.movs.map((m) => m.fecha)].sort()[0] || hoy();
const mesesEntre = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) + 1;

/* ============================================================ cálculos */
function estado(d) {
  if (d.anulado) return 'ANULADO';
  if (d.pagado >= d.neto - 1) return d.clase === 'GASTO' && debeSocio(d) > 0.5 ? 'SOCIO' : 'PAGADO';
  if (d.vence && d.vence < hoy()) return 'VENCIDO';
  return d.pagado > 0 ? 'PARCIAL' : 'PENDIENTE';
}
const saldo = (d) => (d.anulado ? 0 : r2(d.neto - d.pagado));
/* préstamos de los socios (1.13.5): gasto que un socio pagó con su dinero (pago desde su bolsillo) para que la empresa
   arranque. Es una deuda de la empresa con ese socio, que se le devuelve con las utilidades. Lo que se le devuelve a cada
   bolsillo (reembolsos o transferencias que le entran) se aplica a sus gastos del más antiguo al más nuevo; así cada
   gasto sabe cuánto se le debe todavía al socio. */
let deudaCache = null;
function deudasSocio() {
  const firma = K.docs.map((d) => d.id + (d.ver || '') + (d.anulado ? 'a' : '') + (d.pagos || []).map((p) => p.cuenta + p.valor + (p.aporte ? 'x' : '')).join()).join('|') + '#' + K.movs.map((m) => m.id + m.valor + m.cuenta + m.destino + (m.docRef || '')).join() + '#' + K.cuentas.map((c) => c.id + c.tipo).join();
  if (deudaCache && deudaCache.firma === firma) return deudaCache;
  const porDoc = new Map(), porSocio = new Map(), F = flujos();
  K.cuentas.filter((c) => c.tipo === 'SOCIO').forEach((c) => {
    const entra = F.filter((f) => f.cuenta === c.id && f.valor > 0 && !f.implicito);
    const pagos = F.filter((f) => f.cuenta === c.id && f.valor < 0 && f.doc && f.doc.clase === 'GASTO' && !f.doc.anulado && !(f.pago && f.pago.aporte));
    const resta = new Map(); pagos.forEach((f) => resta.set(f, -f.valor));
    let devuelto = Math.max(0, c.saldoIni || 0);
    entra.forEach((f) => {   // 1.13.8: abono dirigido a un gasto (docRef) se aplica primero a ese gasto
      let v = f.valor; const ref = f.mov && f.mov.docRef;
      if (ref) pagos.filter((p) => p.doc.id === ref).forEach((p) => { const cub = Math.min(resta.get(p), v); resta.set(p, resta.get(p) - cub); v -= cub; });
      devuelto += v;
    });
    let tot = 0;
    pagos.forEach((f) => { const v = resta.get(f), cub = Math.min(v, devuelto); devuelto -= cub; const debe = r2(v - cub); if (debe > 0.5) { porDoc.set(f.doc.id, r2((porDoc.get(f.doc.id) || 0) + debe)); tot += debe; } });
    porSocio.set(c.id, r2(tot));
  });
  deudaCache = { firma, porDoc, porSocio };
  return deudaCache;
}
const debeSocio = (d) => (d.anulado || d.clase !== 'GASTO' ? 0 : deudasSocio().porDoc.get(d.id) || 0);
const socioDe = (d) => { const p = (d.pagos || []).find((x) => (cuenta(x.cuenta) || {}).tipo === 'SOCIO' && !x.aporte) || (d.pagos || []).find((x) => (cuenta(x.cuenta) || {}).tipo === 'SOCIO'); return p ? cuenta(p.cuenta) : null; };
/* cómo se lee un pago: de qué cuenta salió y, si fue de un socio, si se le devuelve o no */
const pagoTxt = (p) => { const c = cuenta(p.cuenta) || {}; return c.tipo === 'SOCIO' ? (p.aporte ? 'Aporte de ' + nomSocio(c) + ' (no se devuelve)' : 'Préstamo de ' + nomSocio(c) + ' (se le devuelve)') : c.nombre || ''; };
const corto = (n) => String(n || '').replace(/^Bolsillo\s+/i, '').split(/\s+/).slice(0, 3).join(' ');
const nomSocio = (c) => (esCompartido(c) ? 'los dos socios' : corto((c || {}).socio || (c || {}).nombre));
const porPagarDoc = (d) => r2(saldo(d) + debeSocio(d));
const vivos = (clase) => K.docs.filter((d) => d.clase === clase && !d.anulado);
/* costo de un gasto para resultados: si la empresa es responsable de IVA y el gasto es deducible, el IVA se descuenta */
const costo = (d) => d.base + d.otros + (K.cfg.ivaResp && d.deducible ? 0 : d.iva);
const cuenta = (id) => K.cuentas.find((c) => c.id === id);
/* todos los movimientos de dinero, cada uno con su efecto en una cuenta */
function flujos() {
  const L = [];
  K.docs.forEach((d) => (d.pagos || []).forEach((p) => {
    L.push({ fecha: p.fecha, cuenta: p.cuenta, valor: d.clase === 'INGRESO' ? p.valor : -p.valor, ref: d.id, doc: d, pago: p,
      det: (d.clase === 'INGRESO' ? 'Recaudo · ' : 'Pago · ') + d.tercero, sub: d.concepto || d.categoria, clase: d.clase === 'INGRESO' ? 'REC' : 'PAG' });
    // pago que un socio hizo con su dinero y que NO se le devuelve: es un aporte a la empresa, así su bolsillo no queda con deuda
    if (p.aporte && d.clase === 'GASTO' && !d.anulado && (cuenta(p.cuenta) || {}).tipo === 'SOCIO') L.push({ fecha: p.fecha, cuenta: p.cuenta, valor: p.valor, ref: d.id, doc: d, pago: p, implicito: true,
      det: 'Aporte de socios · ' + nomSocio(cuenta(p.cuenta)), sub: 'Pagó ' + d.tercero + ' · no se le devuelve', clase: 'APORTE' });
  }));
  K.movs.forEach((m) => {
    const [n, s] = MV[m.tipo] || ['Movimiento', 0];
    if (m.tipo === 'TRANSFERENCIA' || m.tipo === 'REEMBOLSO') {
      L.push({ fecha: m.fecha, cuenta: m.cuenta, valor: -m.valor, ref: m.id, mov: m, det: n + ' → ' + ((cuenta(m.destino) || {}).nombre || ''), sub: m.concepto, clase: 'INT' });
      L.push({ fecha: m.fecha, cuenta: m.destino, valor: m.valor, ref: m.id, mov: m, det: n + ' ← ' + ((cuenta(m.cuenta) || {}).nombre || ''), sub: m.concepto, clase: 'INT' });
    } else L.push({ fecha: m.fecha, cuenta: m.cuenta, valor: s * m.valor, ref: m.id, mov: m, det: n + (m.tercero ? ' · ' + m.tercero : ''), sub: m.concepto, clase: m.tipo });
  });
  return L.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
function saldoCuenta(c, hasta = '9999-12-31') {
  return r2((c.fechaIni <= hasta ? c.saldoIni || 0 : 0) + flujos().filter((f) => f.cuenta === c.id && f.fecha <= hasta).reduce((a, f) => a + f.valor, 0));
}
const DISP = ['BANCO', 'CAJA', 'BILLETERA'];
function posicion(hasta) {
  const s = (t) => K.cuentas.filter((c) => t.includes(c.tipo)).reduce((a, c) => a + saldoCuenta(c, hasta), 0);
  const socios = K.cuentas.filter((c) => c.tipo === 'SOCIO').reduce((a, c) => a + Math.min(0, saldoCuenta(c, hasta)), 0);
  const prest = K.movs.filter((m) => m.fecha <= hasta && (m.tipo === 'PRESTAMO' || m.tipo === 'ABONO_PRESTAMO')).reduce((a, m) => a + (m.tipo === 'PRESTAMO' ? m.valor : -m.valor), 0);
  return { disponible: r2(s(DISP)), tarjetas: r2(-Math.min(0, s(['TARJETA']))), socios: r2(-socios), prestamos: r2(prest) };
}
/* depreciación en línea recta, por mes, desde el mes de compra */
function depreciacion(a, b) {
  let t = 0;
  vivos('GASTO').filter((d) => d.activo && d.activo.vida > 0).forEach((d) => {
    const cuota = costo(d) / d.activo.vida, m0 = d.fecha.slice(0, 7);
    for (let k = 0; k < d.activo.vida; k++) { const m = sumMes(m0, k); if (m >= a.slice(0, 7) && m <= b.slice(0, 7)) t += cuota; }
  });
  return r2(t);
}
function resultados(a, b) {
  const enR = (d) => d.fecha >= a && d.fecha <= b;
  const ing = vivos('INGRESO').filter(enR), gas = vivos('GASTO').filter(enR);
  const porCat = (L, f) => { const m = new Map(); L.forEach((d) => m.set(d.categoria || 'Sin categoría', (m.get(d.categoria || 'Sin categoría') || 0) + f(d))); return [...m.entries()].sort((x, y) => y[1] - x[1]); };
  const G = {}; Object.keys(GRUPOS).forEach((g) => { G[g] = porCat(gas.filter((d) => grupoDe(d.categoria) === g), costo); });
  const tot = (L) => r2(L.reduce((s, x) => s + x[1], 0));
  const r = { ingresos: porCat(ing, (d) => d.base), G };
  r.tIng = tot(r.ingresos); r.tCosto = tot(G.COSTO); r.bruta = r2(r.tIng - r.tCosto);
  r.tAdmin = tot(G.ADMIN); r.dep = depreciacion(a, b); r.oper = r2(r.bruta - r.tAdmin - r.dep);
  r.tFin = tot(G.FINANCIERO); r.antes = r2(r.oper - r.tFin); r.tImp = tot(G.IMPUESTO); r.neta = r2(r.antes - r.tImp);
  r.tActivo = tot(G.ACTIVO);
  r.retenciones = r2(ing.reduce((s, d) => s + d.retTotal, 0));
  r.ivaGen = r2(ing.reduce((s, d) => s + d.iva, 0)); r.ivaDesc = r2(gas.filter((d) => d.deducible).reduce((s, d) => s + d.iva, 0));
  return r;
}
function caja(a, b) {
  const L = flujos().filter((f) => f.fecha >= a && f.fecha <= b && f.clase !== 'INT');
  return { ent: r2(L.filter((f) => f.valor > 0).reduce((s, f) => s + f.valor, 0)), sal: r2(-L.filter((f) => f.valor < 0).reduce((s, f) => s + f.valor, 0)) };
}

/* ============================================================ datos */
async function cargar() {
  const r = await HR.apiOk('contDatos');
  Object.assign(K, { cfg: r.cfg || {}, cuentas: r.cuentas, docs: r.docs, movs: r.movs, cargado: true });
}
const reemplazar = (L, x) => { const i = L.findIndex((y) => y.id === x.id); if (i >= 0) L[i] = x; else L.push(x); };

/* ============================================================ vista principal */
const TABS = [['resumen', 'Resumen'], ['ingresos', 'Ingresos'], ['gastos', 'Gastos'], ['cuentas', 'Cuentas y movimientos'], ['informes', 'Informes'], ['ajustes', 'Ajustes']];
async function contab() {
  const V = $('#v-contabilidad');
  V.innerHTML = `<div class="cab"><div><h1 class="t">Contabilidad</h1><p>Ingresos, gastos, cuentas, cartera y resultados de HYDRO-ROV. Solo la ven los socios y quien lleva la contabilidad.</p></div>
      <div class="cab-acc"><button class="btn pri" data-ct="gasto">${ico('mas')}Registrar gasto</button><button class="btn" data-ct="ingreso">${ico('mas')}Registrar ingreso</button>
      <button class="btn" data-ct="importar-elegir" title="Formato de Excel para cargar muchos gastos o ingresos a la vez">${ico('subir')}Importar desde Excel</button>
      <button class="btn" data-ct="reportes" title="Informes listos para imprimir o guardar en PDF">${ico('pdf')}Imprimir reportes</button>
      <button class="btn" data-ct="exportar" title="Excel con ingresos, gastos, pagos, movimientos y saldos">${ico('descarga')}Exportar para el contador</button>
      <button class="btn" data-ct="drive" title="Carpeta de Drive con los soportes">${ico('drive')}Soportes en Drive</button></div></div>
    <div class="tabs ct-tabs" role="tablist">${TABS.map(([k, l]) => `<button class="tab${K.tab === k ? ' on' : ''}" data-tab="${k}" role="tab">${l}</button>`).join('')}</div>
    <div class="tools ct-per" id="ct-per"></div>
    <div id="ct-cuerpo"><div class="vacio"><div class="spin" style="margin:0 auto"></div></div></div>`;
  try { await cargar(); } catch (e) { $('#ct-cuerpo').innerHTML = `<div class="vacio"><h3>No se pudo cargar la contabilidad</h3><p>${esc(e.message)}</p></div>`; return; }
  if (K.cuentas.some((c) => c.tipo === 'SOCIO') && !K.cuentas.some(esCompartido)) asegurarCuentas().then((x) => { if (x) pintar(); }).catch(() => {});   // agrega el bolsillo compartido
  if (HR.cargarCotizaciones && HR.cotIndice && !(HR.cotIndice() || []).length) HR.cargarCotizaciones().then(() => { if (K.tab === 'informes') pintar(); }).catch(() => {});
  pintar();
  if (HR.avisos) HR.avisos.leidos('contabilidad');
}
function pintarPeriodo() {
  const box = $('#ct-per'); if (!box) return;
  const sinPer = K.tab === 'ajustes' || (K.tab === 'cuentas' && false);
  box.classList.toggle('hide', sinPer);
  const nav = K.modo === 'todo' ? '' : `<div class="ag-nav"><button class="hb" data-ct="per" data-d="-1" aria-label="Anterior">${ico('atras')}</button><b>${esc(perTxt())}</b><button class="hb rot" data-ct="per" data-d="1" aria-label="Siguiente">${ico('atras')}</button></div>`;
  box.innerHTML = `${nav}<div class="chips seg">${[['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Todo']].map(([k, l]) => `<button class="chip${K.modo === k ? ' on' : ''}" data-ct="modo" data-m="${k}">${l}</button>`).join('')}</div>
    ${K.modo !== 'todo' && (K.mes !== hoy().slice(0, 7) || K.anio !== hoy().slice(0, 4)) ? '<button class="chip" data-ct="hoy">Hoy</button>' : ''}`;
}
function pintar() {
  $$('.ct-tabs .tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === K.tab));
  pintarPeriodo();
  const B = $('#ct-cuerpo'); if (!B) return;
  ({ resumen: vResumen, ingresos: () => vDocs('INGRESO'), gastos: () => vDocs('GASTO'), cuentas: vCuentas, informes: vInformes, ajustes: vAjustes })[K.tab](B);
}
/* sin cuenta bancaria todavía: se trabaja con el «bolsillo» de cada socio; la empresa queda debiéndoles lo que paguen */
function avisoSinBanco() {
  if (K.cuentas.some((c) => c.tipo === 'BANCO' || c.tipo === 'CAJA')) return '';
  return `<div class="ct-aviso">${ico('conta')}<div><b>Aún sin cuenta ni caja menor de la empresa</b><span>Lo que paguen los socios queda como <strong>préstamo de socio</strong> (bolsillo de cada uno o el compartido): la app lleva lo que la empresa le debe a cada uno, para devolvérselo con las utilidades. Cuando creen la caja menor o la cuenta, regístrela aquí.</span></div>
    <span class="ct-aviso-b"><button class="btn sm" data-ct="cuenta" data-tipo="CAJA">${ico('mas')}Crear caja menor</button><button class="btn sm" data-ct="cuenta" data-tipo="BANCO">${ico('mas')}Crear cuenta bancaria</button></span></div>`;
}
/* los dos bolsillos de los socios se crean solos la primera vez que se registra algo */
let creandoBolsillos = null;
const COMPARTIDO = 'Los dos socios';
const esCompartido = (c) => !!c && c.tipo === 'SOCIO' && sinTilde(c.socio || '') === sinTilde(COMPARTIDO);
/* bolsillos: uno por socio y uno compartido (lo que pagaron entre los dos). Se crean los que falten. */
function asegurarCuentas() {
  if (creandoBolsillos) return creandoBolsillos;
  const socios = (HR.C && HR.C.SOCIOS && HR.C.SOCIOS.length) ? HR.C.SOCIOS : ['Socio 1', 'Socio 2'];
  const comp = socios.length > 1 ? [{ nombre: 'Bolsillo compartido (los dos socios)', socio: COMPARTIDO }] : [];
  // sin cuentas: los bolsillos de cada socio y el compartido; con bolsillos pero sin el compartido: solo ese
  const faltan = !K.cuentas.length ? socios.map((sn) => ({ nombre: 'Bolsillo ' + sn, socio: sn })).concat(comp)
    : K.cuentas.some((c) => c.tipo === 'SOCIO') && !K.cuentas.some(esCompartido) ? comp : [];
  if (!faltan.length) return Promise.resolve(false);
  creandoBolsillos = (async () => {
    const pr = HR.progreso('Preparando los bolsillos de los socios…'); pr.set(0.4);
    try {
      for (const f of faltan) { const r = await HR.apiOk('contCuenta', { cuenta: { nombre: f.nombre, tipo: 'SOCIO', socio: f.socio, fechaIni: hoy() } }); reemplazar(K.cuentas, r.cuenta); }
      return true;
    } catch (err) { await cargar(); if (!K.cuentas.length) throw err; return false; } finally { pr.fin(); creandoBolsillos = null; }
  })();
  return creandoBolsillos;
}
const apellido = (n) => { const w = sinTilde(n).split(/\s+/).filter(Boolean); return w.length >= 3 ? w[2] : w[w.length - 1] || ''; };
const kp = (l, v, s, cls = '') => `<div class="kpi ${cls}"><div class="l">${l}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;

/* ---------- resumen */
function vResumen(B) {
  const [a, b] = rango(), R = resultados(a, b), P = posicion(hoy()), cj = caja(a, b);
  const porCobrar = vivos('INGRESO').reduce((s, d) => s + saldo(d), 0), vencido = vivos('INGRESO').filter((d) => estado(d) === 'VENCIDO').reduce((s, d) => s + saldo(d), 0);
  const porPagar = vivos('GASTO').reduce((s, d) => s + saldo(d), 0), sinSop = vivos('GASTO').filter((d) => !d.soporte);
  const margen = R.tIng ? Math.round((R.neta / R.tIng) * 100) : null;
  const h = hoy();
  const cobrar = vivos('INGRESO').filter((d) => saldo(d) > 0.5).sort((x, y) => ((x.vence || x.fecha) < (y.vence || y.fecha) ? -1 : 1));
  const pagar = vivos('GASTO').filter((d) => porPagarDoc(d) > 0.5).sort((x, y) => ((x.vence || x.fecha) < (y.vence || y.fecha) ? -1 : 1));
  const pend = (d) => `<button type="button" class="ct-pend" data-doc="${esc(d.id)}"><span><b>${esc(d.tercero)}</b><small>${esc(d.id)}${d.numero ? ' · ' + esc(d.numero) : ''} · ${debeSocio(d) > 0.5 ? 'préstamo de ' + esc(nomSocio(socioDe(d))) : d.vence ? (d.vence < h ? 'venció ' : 'vence ') + esc(fC(d.vence)) : esc(fC(d.fecha))}</small></span><em class="${estado(d)}">${pesos(d.clase === 'GASTO' ? porPagarDoc(d) : saldo(d))}</em></button>`;
  B.innerHTML = `${avisoSinBanco()}<div class="ct-kpis">
      ${kp('Disponible hoy', pesos(P.disponible), 'bancos, caja y billeteras', 'kpi-ml')}
      ${kp('Utilidad · ' + esc(perTxt()), pesos(R.neta), margen == null ? 'sin ingresos en el período' : margen + '% de los ingresos', R.neta < 0 ? 'neg' : '')}
      ${kp('Por cobrar', pesos(porCobrar), vencido > 0.5 ? `<span class="rojo">${pesos(vencido)} vencido</span>` : 'nada vencido')}
      ${kp('Por pagar', pesos(porPagar + P.socios), P.socios > 0.5 ? `${pesos(P.socios)} a socios` : 'proveedores')}</div>
    <div class="ct-kpis ct-k2">
      ${kp('Ingresos del período', pesos(R.tIng), 'valor antes de IVA')}${kp('Gastos del período', pesos(R.tCosto + R.tAdmin + R.tFin + R.tImp), R.tActivo ? pesos(R.tActivo) + ' en equipos aparte' : 'costos y gastos')}
      ${kp('Entró / salió de caja', `<span class="ok">${pesos(cj.ent)}</span>`, `salió ${pesos(cj.sal)}`)}${kp('Gastos sin soporte', sinSop.length, sinSop.length ? 'cárguelos para el contador' : 'todo soportado', sinSop.length ? 'alerta' : '')}</div>
    ${bloquesGraficos(a, b, matchMedia('(max-width:640px)').matches)}
    <div class="ct-g2">
      <section class="card"><h3>Por cobrar ${cobrar.length ? `<small>${cobrar.length}</small>` : ''}</h3>${cobrar.length ? cobrar.slice(0, 8).map(pend).join('') : '<p class="mut">No hay facturas por cobrar.</p>'}</section>
      <section class="card"><h3>Por pagar ${pagar.length + (P.socios > 0.5 ? 1 : 0) ? `<small>${pagar.length + (P.socios > 0.5 ? 1 : 0)}</small>` : ''}</h3>${pagar.slice(0, 8).map(pend).join('')}
        ${K.cuentas.filter((c) => c.tipo === 'SOCIO' && saldoCuenta(c) < -0.5).map((c) => `<button type="button" class="ct-pend" data-ct="reembolso" data-cu="${esc(c.id)}"><span><b>Reembolsar a ${esc(c.socio || c.nombre)}</b><small>pagó gastos de la empresa con su dinero</small></span><em>${pesos(-saldoCuenta(c))}</em></button>`).join('')}
        ${!pagar.length && !(P.socios > 0.5) ? '<p class="mut">Nada pendiente por pagar.</p>' : ''}</section></div>
    ${sinSop.length ? `<section class="card ct-sinsop"><h3>Gastos sin soporte <small>${sinSop.length}</small></h3>${sinSop.slice(0, 6).map((d) => `<button type="button" class="ct-pend" data-doc="${esc(d.id)}"><span><b>${esc(d.tercero)}</b><small>${esc(d.id)} · ${esc(fC(d.fecha))} · ${esc(d.sinSoporte ? 'sin soporte' + (d.motivoSin ? ': ' + d.motivoSin : '') : 'falta cargar el soporte')}</small></span><em>${pesos(d.total)}</em></button>`).join('')}</section>` : ''}`;
}
/* ============================================================ gráficos (1.13.2)
   SVG propios, sin librerías. Paleta validada (CVD y contraste) en claro y oscuro: --s1 ingresos/entradas,
   --s2 gastos/salidas, --s3 y --s4 para los grupos de gasto. Cada marca tiene su detalle al pasar el dedo o el
   mouse (data-tip) y cada gráfico de 2 series tiene su leyenda. */
const compacto = (n) => (n >= 1e6 ? (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : String(Math.round(n)));
const compactoS = (n) => (n < -0.5 ? '−$' : '$') + compacto(Math.abs(n));
const mesCorto = (m) => MESES[Number(m.slice(5)) - 1].slice(0, 3);
const mesesHasta = (fin, n) => { const M = []; for (let k = n - 1; k >= 0; k--) M.push(sumMes(fin, -k)); return M; };
function mesesDe(a, b, minimo) {   // los meses del período; si es uno solo, los últimos «minimo» para que se vea la tendencia
  const h = hoy(), z = (b > h ? h : b).slice(0, 7), ini = (a < '1900' ? primeraFecha() : a).slice(0, 7);
  const n = Math.max(1, mesesEntre(ini, z));
  return mesesHasta(z, Math.min(24, Math.max(n, minimo)));
}
function datosMes(m) {
  const a = m + '-01', z = finMes(m), R = resultados(a, z), c = caja(a, z), h = hoy();
  return { m, ing: R.tIng, gas: r2(R.tCosto + R.tAdmin + R.tFin + R.tImp + R.dep), neta: R.neta, ent: c.ent, sal: c.sal, disp: a > h ? null : posicion(z < h ? z : h).disponible };
}
function escala(min, max) {
  const span = Math.max(1, max - min), p0 = span / 3, p = Math.pow(10, Math.floor(Math.log10(p0))), f = p0 / p;
  const paso = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p, T = [];
  for (let v = Math.floor(min / paso) * paso; v <= Math.ceil(max / paso) * paso + paso / 2; v += paso) T.push(Math.round(v));
  return T;
}
function barra(x, y0, y1, w, cls) {   // barra con el extremo de datos redondeado (4 px) y la base recta sobre el eje
  const h = Math.abs(y1 - y0); if (h < 0.6) return '';
  const r = Math.min(4, w / 2, h), s = y1 < y0 ? 1 : -1;
  return `<path class="${cls}" d="M${x},${y0}V${y1 + s * r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + s * r}V${y0}Z"/>`;
}
const leyenda = (L) => `<div class="ct-ley">${L.map(([n, c]) => `<span><i class="${c}"></i>${esc(n)}</span>`).join('')}</div>`;
/* barras agrupadas por mes: M = [{ m, v: [..] }], series = [[nombre, clase]] */
function gBarras(M, series, o = {}) {
  const vals = M.flatMap((x) => x.v);
  if (!vals.some((v) => Math.abs(v) > 0.5)) return null;
  const W = o.W || 640, H = o.H || 210, pl = 48, pr = 6, pt = 10, pb = 24;
  const T = escala(Math.min(0, ...vals), Math.max(0, ...vals)), lo = T[0], hi = T[T.length - 1];
  const y = (v) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo || 1));
  const bw = (W - pl - pr) / M.length, n = series.length, gap = 2, ancho = Math.max(3, Math.min(20, (bw * 0.7 - gap * (n - 1)) / n));
  const grid = T.map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'g0' : 'gl'}"/><text x="${pl - 6}" y="${y(v) + 3.5}" text-anchor="end" class="ax">${compactoS(v)}</text>`).join('');
  const anios = new Set(M.map((x) => x.m.slice(0, 4))).size > 1;
  const cuerpo = M.map((x, i) => {
    const cx = pl + i * bw + bw / 2, x0 = cx - (n * ancho + gap * (n - 1)) / 2;
    const tip = mesTxt(x.m) + '\n' + series.map(([sn], k) => sn + ': ' + pesos(x.v[k])).join('\n');
    const lab = mesCorto(x.m) + (anios && (i === 0 || x.m.endsWith('-01')) ? ' ' + x.m.slice(2, 4) : '');
    return `<g class="hv" data-tip="${esc(tip)}"><rect class="hit" x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}"/>${x.v.map((v, k) => barra(x0 + k * (ancho + gap), y(0), y(v), ancho, series[k][1])).join('')}
      ${M.length <= 14 || i % 2 === 0 ? `<text x="${cx}" y="${H - 7}" text-anchor="middle" class="ax">${lab}</text>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="ct-svg" role="img" aria-label="${esc(o.aria || '')}">${grid}${cuerpo}</svg>${series.length > 1 ? leyenda(series) : ''}`;
}
/* una serie en línea (2 px, marcadores de 8 px), con el último valor rotulado */
function gLinea(M, cls, o = {}) {
  const P = M.filter((x) => x.v != null);
  if (!P.length || !P.some((x) => Math.abs(x.v) > 0.5)) return null;
  const W = o.W || 640, H = o.H || 210, pl = 48, pr = 58, pt = 14, pb = 24, vals = P.map((x) => x.v);
  const T = escala(Math.min(0, ...vals), Math.max(0, ...vals)), lo = T[0], hi = T[T.length - 1];
  const y = (v) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo || 1)), bw = (W - pl - pr) / M.length, cx = (i) => pl + i * bw + bw / 2;
  const grid = T.map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'g0' : 'gl'}"/><text x="${pl - 6}" y="${y(v) + 3.5}" text-anchor="end" class="ax">${compactoS(v)}</text>`).join('');
  const pts = M.map((x, i) => (x.v == null ? null : [cx(i), y(x.v), x])).filter(Boolean);
  const d = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('');
  const anios = new Set(M.map((x) => x.m.slice(0, 4))).size > 1;
  const ult = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" class="ct-svg" role="img" aria-label="${esc(o.aria || '')}">${grid}
    <path d="${d}" class="ln ${cls}"/>
    ${M.map((x, i) => `<g class="hv" data-tip="${esc(mesTxt(x.m) + '\n' + (o.nombre || '') + ': ' + (x.v == null ? '—' : pesos(x.v)))}"><rect class="hit" x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}"/>
      ${x.v == null ? '' : `<circle cx="${cx(i)}" cy="${y(x.v)}" r="4" class="pt ${cls}"/>`}${M.length <= 14 || i % 2 === 0 ? `<text x="${cx(i)}" y="${H - 7}" text-anchor="middle" class="ax">${mesCorto(x.m)}${anios && (i === 0 || x.m.endsWith('-01')) ? ' ' + x.m.slice(2, 4) : ''}</text>` : ''}</g>`).join('')}
    <text x="${ult[0] + 9}" y="${ult[1] + 4}" class="vl">${compactoS(ult[2].v)}</text></svg>`;
}
/* barras horizontales con nombre y valor (categorías, clientes, cuentas) */
function hBarras(L, o = {}) {
  if (!L.length) return null;
  const max = Math.max(...L.map((x) => Math.abs(x[1]))) || 1;
  return `<div class="ct-barras ct-hb">${L.map(([n, v, cls, sub]) => `<div class="ct-b hv" data-tip="${esc(n + '\n' + (sub || pesos(v)))}"><span title="${esc(n)}">${esc(n)}</span><i><b style="width:${Math.max(2, (Math.abs(v) / max) * 100)}%" class="${cls || 's1'}"></b></i><em class="${v < -0.5 ? 'rojo' : ''}">${pesos(v)}</em></div>`).join('')}</div>${o.ley ? leyenda(o.ley) : ''}`;
}
const GCLS = { COSTO: 's1', ADMIN: 's3', FINANCIERO: 's4', IMPUESTO: 's2', ACTIVO: 's0' };
function grafCats(R) {
  const L = Object.keys(GRUPOS).filter((g) => g !== 'ACTIVO').flatMap((g) => R.G[g]).sort((x, y) => y[1] - x[1]);
  if (!L.length) return '<p class="mut">Sin gastos en el período.</p>';
  const top = L.slice(0, 8), resto = L.slice(8).reduce((s, x) => s + x[1], 0);
  const F = top.map(([c, v]) => [c, v, GCLS[grupoDe(c)]]); if (resto) F.push(['Otras categorías', resto, 's0']);
  const grupos = [...new Set(top.map(([c]) => grupoDe(c)))].map((g) => [GRUPOS[g].replace(/ de operación| y ventas/, ''), GCLS[g]]);
  if (R.dep) F.push(['Depreciación de equipos', R.dep, 's3']);
  return hBarras(F.sort((x, y) => y[1] - x[1]), { ley: grupos.length > 1 ? grupos : null });
}
function porCliente(a, b, n = 7) {
  const m = new Map(); vivos('INGRESO').filter((d) => d.fecha >= a && d.fecha <= b).forEach((d) => m.set(d.tercero, (m.get(d.tercero) || 0) + d.base));
  const L = [...m.entries()].sort((x, y) => y[1] - x[1]), top = L.slice(0, n), resto = L.slice(n).reduce((s, x) => s + x[1], 0);
  return top.map(([c, v]) => [c, v, 's1']).concat(resto ? [['Otros clientes', resto, 's0']] : []);
}
/* cartera por edades: una barra apilada (azul neutro = al día; naranja de claro a oscuro = más vencido) */
function gEdades(clase) {
  const { B } = edades(vivos(clase), clase), tot = B.reduce((s, x) => s + x[1], 0);
  if (tot < 0.5) return null;
  return `<div class="ct-apil">${B.map(([l, v], i) => (v > 0.5 ? `<i class="e${i} hv" style="flex:${v}" data-tip="${esc(l + '\n' + pesos(v) + ' · ' + Math.round((v / tot) * 100) + '%')}"></i>` : '')).join('')}</div>
    <div class="ct-ley ct-ley-ed">${B.map(([l, v], i) => `<span><i class="e${i}"></i>${l}<b>${pesos(v)}</b></span>`).join('')}</div>`;
}
function gCuentas(hasta) {
  const L = K.cuentas.filter((c) => c.activa !== false).map((c) => { const v = saldoCuenta(c, hasta); return [c.nombre, v, v < -0.5 ? 's2' : 's1', c.tipo === 'SOCIO' ? (v < -0.5 ? 'la empresa le debe ' + pesos(-v) : pesos(v)) : c.tipo === 'TARJETA' && v < -0.5 ? 'deuda ' + pesos(-v) : pesos(v)]; })
    .filter((x) => Math.abs(x[1]) > 0.5).sort((x, y) => y[1] - x[1]);
  return hBarras(L, { ley: L.some((x) => x[1] < 0) ? [['Saldo a favor', 's1'], ['Deuda (a socios o tarjetas)', 's2']] : null });
}
const tarjetaG = (t, sub, g, vacio) => `<section class="card ct-graf"><h3>${t}${sub ? ` <small>${sub}</small>` : ''}</h3>${g || `<p class="mut">${vacio}</p>`}</section>`;
/* los gráficos del Resumen (y del reporte impreso): W fijo para impresión */
function bloquesGraficos(a, b, movil, imprimir) {
  const ms = imprimir ? mesesDe(a, b, 6) : mesesHasta(((b > hoy() ? hoy() : b)).slice(0, 7), movil ? 6 : 12);
  const D = ms.map(datosMes), W = movil ? 340 : 640, H = movil ? 190 : 210, o = { W, H };
  let acu = 0; const ac = D.map((x) => ({ m: x.m, v: (acu = r2(acu + x.neta)) }));
  const nm = ms.length + ' mes' + (ms.length === 1 ? '' : 'es'), R = resultados(a, b), corte = b > hoy() ? hoy() : b;
  return `<div class="ct-g2">
      ${tarjetaG('Ingresos y gastos por mes', nm, gBarras(D.map((x) => ({ m: x.m, v: [x.ing, x.gas] })), [['Ingresos', 's1'], ['Gastos', 's2']], Object.assign({ aria: 'Ingresos y gastos por mes' }, o)), 'Aún no hay ingresos ni gastos registrados.')}
      ${tarjetaG('Utilidad acumulada', nm, gLinea(ac, 's1', Object.assign({ nombre: 'Utilidad acumulada', aria: 'Utilidad acumulada' }, o)), 'Sin resultados todavía.')}</div>
    <div class="ct-g2">
      ${tarjetaG('Flujo de caja: lo que entró y salió', nm, gBarras(D.map((x) => ({ m: x.m, v: [x.ent, x.sal] })), [['Entró', 's1'], ['Salió', 's2']], Object.assign({ aria: 'Entradas y salidas de caja' }, o)), 'Aún no hay recaudos ni pagos registrados.')}
      ${tarjetaG('Disponible al cierre de cada mes', 'bancos, caja y billeteras', gLinea(D.map((x) => ({ m: x.m, v: x.disp })), 's1', Object.assign({ nombre: 'Disponible', aria: 'Disponible al cierre de cada mes' }, o)), 'Sin saldos en cuentas todavía.')}</div>
    <div class="ct-g2">
      <section class="card ct-graf"><h3>Gastos por categoría <small>${esc(perTxt())}</small></h3>${grafCats(R)}</section>
      ${tarjetaG('Ingresos por cliente', esc(perTxt()), hBarras(porCliente(a, b)), 'Sin ingresos en el período.')}</div>
    <div class="ct-g2">
      ${tarjetaG('Cartera por cobrar según vencimiento', 'a hoy', gEdades('INGRESO'), 'No hay facturas por cobrar.')}
      ${tarjetaG('Saldos de las cuentas', 'al ' + esc(fC(corte)), gCuentas(corte), 'Sin cuentas con saldo.')}</div>`;
}
/* detalle al pasar el mouse o tocar una marca */
let tipEl = null;
function verTip(el, x, y) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'ct-tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
  const [t, ...r] = el.dataset.tip.split('\n');
  tipEl.innerHTML = `<b>${esc(t)}</b>${r.map((l) => `<span>${esc(l)}</span>`).join('')}`; tipEl.classList.add('on');
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14)) + 'px'; tipEl.style.top = Math.max(8, y - h - 12 < 8 ? y + 18 : y - h - 12) + 'px';
}
const ocultarTip = () => { if (tipEl) tipEl.classList.remove('on'); };
document.addEventListener('mousemove', (e) => { const g = e.target.closest && e.target.closest('#v-contabilidad .hv[data-tip]'); if (g) verTip(g, e.clientX, e.clientY); else ocultarTip(); });
document.addEventListener('touchstart', (e) => { const g = e.target.closest && e.target.closest('#v-contabilidad .hv[data-tip]'); if (g) { const t = e.touches[0]; verTip(g, t.clientX, t.clientY); } else ocultarTip(); }, { passive: true });
addEventListener('scroll', ocultarTip, { passive: true });

/* ============================================================ reportes para imprimir o guardar en PDF (1.13.2) */
const REPS = [['resumen', 'Resumen gerencial con gráficos'], ['resultados', 'Estado de resultados'], ['mensual', 'Mes a mes: ingresos, gastos, utilidad y caja'],
  ['caja', 'Flujo de caja y saldos de las cuentas'], ['libIng', 'Libro de ingresos (facturas)'], ['libGas', 'Libro de gastos'], ['movs', 'Movimientos de tesorería'],
  ['cartera', 'Cartera y cuentas por pagar'], ['trabajos', 'Resultado por trabajo'], ['simple', 'Régimen Simple e IVA'], ['presupuesto', 'Presupuesto contra lo ejecutado'], ['activos', 'Equipos y activos']];
const PRESETS = { socios: ['resumen', 'resultados', 'mensual', 'caja', 'cartera', 'trabajos'], contador: ['resultados', 'libIng', 'libGas', 'movs', 'simple', 'activos'], completo: REPS.map((x) => x[0]) };
function elegirReportes() {
  const [a0, b0] = rango(), ini = a0 < '1900' ? primeraFecha() : a0, fin = b0 > '9000' ? hoy() : b0;
  const sel = new Set(K.repSel || PRESETS.socios);
  const md = abrirModal(`<div class="mh"><h3>Imprimir reportes</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb ct-rep-m">
      <div class="lb">Período</div>
      <div class="chips" id="rp-per">${[['per', perTxt()], ['mes', 'Este mes'], ['anio', 'Este año'], ['rango', 'Otras fechas']].map(([k, l], i) => `<button type="button" class="chip${i ? '' : ' on'}" data-p="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="ct-rep-f hide" id="rp-rango"><label class="campo"><span>Desde</span><input type="date" id="rp-a" value="${esc(ini)}"></label><label class="campo"><span>Hasta</span><input type="date" id="rp-b" value="${esc(fin)}"></label></div>
      <div class="lb" style="margin-top:14px">Qué incluir</div>
      <div class="chips" id="rp-pre"><button type="button" class="chip" data-pre="socios">Para los socios</button><button type="button" class="chip" data-pre="contador">Para el contador</button><button type="button" class="chip" data-pre="completo">Completo</button></div>
      <div class="ct-rep-l">${REPS.map(([k, l]) => `<label class="chk"><input type="checkbox" value="${k}"${sel.has(k) ? ' checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>
      <p class="ayuda-c" style="margin:10px 0 0">Se abre la vista del reporte; desde ahí lo imprime o, en «Destino», elige «Guardar como PDF».</p></div>
    <div class="mf"><button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="ver">${ico('pdf')}Ver reporte</button></div>`);
  md.classList.add('ct-md');
  let per = 'per';
  md.addEventListener('click', (e) => {
    const p = e.target.closest('[data-p]'); if (p) { per = p.dataset.p; $$('#rp-per .chip', md).forEach((c) => c.classList.toggle('on', c === p)); md.querySelector('#rp-rango').classList.toggle('hide', per !== 'rango'); return; }
    const pr = e.target.closest('[data-pre]'); if (pr) { const S = new Set(PRESETS[pr.dataset.pre]); $$('.ct-rep-l input', md).forEach((c) => { c.checked = S.has(c.value); }); return; }
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'cerrar') return cerrarModal();
    const ks = $$('.ct-rep-l input', md).filter((c) => c.checked).map((c) => c.value);
    if (!ks.length) { HR.toast('Elija al menos un reporte.', 'err'); return; }
    let a, b, txt;
    if (per === 'per') { a = ini; b = fin; txt = perTxt(); }
    else if (per === 'mes') { a = hoy().slice(0, 7) + '-01'; b = finMes(hoy().slice(0, 7)); txt = mesTxt(hoy().slice(0, 7)); }
    else if (per === 'anio') { a = hoy().slice(0, 4) + '-01-01'; b = hoy().slice(0, 4) + '-12-31'; txt = 'Año ' + hoy().slice(0, 4); }
    else { a = md.querySelector('#rp-a').value; b = md.querySelector('#rp-b').value; if (!a || !b || a > b) { HR.toast('Revise las fechas del período.', 'err'); return; } txt = 'Del ' + fC(a) + ' al ' + fC(b); }
    K.repSel = ks; cerrarModal(); verReporte(ks, a, b, txt);
  });
}
const htmlDe = (fn) => { const t = document.createElement('div'); fn(t); return t.innerHTML; };
function repMensual(a, b) {
  const D = mesesDe(a, b, 1).map(datosMes), T = (k) => D.reduce((s, x) => s + (x[k] || 0), 0);
  return `<div class="card"><h3>Mes a mes</h3><div class="tw"><table class="tabla ct-t"><thead><tr><th>Mes</th><th class="r">Ingresos</th><th class="r">Gastos</th><th class="r">Utilidad</th><th class="r">Entró a caja</th><th class="r">Salió de caja</th><th class="r">Disponible al cierre</th></tr></thead><tbody>
    ${D.map((x) => `<tr><td>${esc(mesTxt(x.m))}</td><td class="r">${pesos(x.ing)}</td><td class="r">${pesos(x.gas)}</td><td class="r"><b class="${x.neta < 0 ? 'rojo' : ''}">${pesos(x.neta)}</b></td><td class="r">${pesos(x.ent)}</td><td class="r">${pesos(x.sal)}</td><td class="r">${x.disp == null ? '—' : pesos(x.disp)}</td></tr>`).join('')}
    <tr class="totr"><td><b>Total</b></td><td class="r"><b>${pesos(T('ing'))}</b></td><td class="r"><b>${pesos(T('gas'))}</b></td><td class="r"><b>${pesos(T('neta'))}</b></td><td class="r"><b>${pesos(T('ent'))}</b></td><td class="r"><b>${pesos(T('sal'))}</b></td><td></td></tr></tbody></table></div>
    <p class="mut">Gastos incluye la depreciación de los equipos. Cifras causadas por la fecha de cada factura o gasto; la caja, por la fecha de cada pago.</p></div>`;
}
function repCaja(a, b) {
  const corte = b > hoy() ? hoy() : b, cj = caja(a, b);
  const fila = (c) => { const ini = saldoCuenta(c, masDias(a, -1)), fin = saldoCuenta(c, corte); return `<tr><td>${esc(c.nombre)}<small>${esc(CU_TIPOS[c.tipo] || c.tipo)}</small></td><td class="r">${pesos(ini)}</td><td class="r">${pesos(r2(fin - ini))}</td><td class="r"><b class="${fin < -0.5 ? 'rojo' : ''}">${pesos(fin)}</b></td></tr>`; };
  return `<div class="card"><h3>Flujo de caja del período</h3><div class="ct-kpis ct-k2">${kp('Entró', pesos(cj.ent), 'recaudos, aportes y préstamos')}${kp('Salió', pesos(cj.sal), 'pagos, abonos y retiros')}${kp('Diferencia', pesos(r2(cj.ent - cj.sal)), '', cj.ent - cj.sal < 0 ? 'neg' : '')}${kp('Disponible al ' + esc(fC(corte)), pesos(posicion(corte).disponible), 'bancos, caja y billeteras')}</div></div>
    <div class="card"><h3>Saldos de las cuentas</h3><div class="tw"><table class="tabla ct-t"><thead><tr><th>Cuenta</th><th class="r">Saldo inicial</th><th class="r">Movimiento</th><th class="r">Saldo al ${esc(fC(corte))}</th></tr></thead><tbody>${K.cuentas.map(fila).join('') || '<tr><td colspan="4">Sin cuentas.</td></tr>'}</tbody></table></div>
    <p class="mut">En el bolsillo de un socio, un saldo negativo es lo que la empresa le debe.</p></div>`;
}
function repLibro(clase, a, b) {
  const ing = clase === 'INGRESO', L = K.docs.filter((d) => d.clase === clase && d.fecha >= a && d.fecha <= b).sort((x, y) => (x.fecha + x.id < y.fecha + y.id ? -1 : 1));
  const vivosL = L.filter((d) => !d.anulado), T = (f) => vivosL.reduce((s, d) => s + f(d), 0);
  const tit = ing ? 'Libro de ingresos' : 'Libro de gastos';
  if (!L.length) return `<div class="card"><h3>${tit}</h3><p class="mut">Sin registros en el período.</p></div>`;
  const conIva = L.some((d) => d.iva > 0.5), conRet = L.some((d) => d.retTotal > 0.5), conSal = L.some((d) => saldo(d) > 0.5);   // columnas vacías no se imprimen
  const C = [['Fecha', (d) => esc(fC(d.fecha))], ['Código', (d) => `<span class="mono">${esc(d.id)}</span>${d.numero ? `<small>${esc(d.numero)}</small>` : ''}`],
    [ing ? 'Cliente' : 'Proveedor', (d) => esc(d.tercero) + (d.nit ? `<small>${esc(d.nit)}</small>` : '')],
    ['Concepto', (d) => esc(d.categoria || '') + (d.concepto && d.concepto !== d.categoria ? `<small>${esc(d.concepto)}</small>` : '') + (d.anulado ? '<small>ANULADO</small>' : '')],
    ['Base', (d) => pesos(d.base), 'r', (d) => d.base]];
  if (conIva) C.push(['IVA', (d) => (d.iva ? pesos(d.iva) : ''), 'r', (d) => d.iva]);
  if (conRet) C.push(['Retenciones', (d) => (d.retTotal ? pesos(d.retTotal) : ''), 'r', (d) => d.retTotal]);
  C.push(['Total', (d) => `<b>${pesos(d.total)}</b>`, 'r', (d) => d.total]);
  if (conSal) C.push(['Saldo', (d) => (saldo(d) > 0.5 ? pesos(saldo(d)) : '—'), 'r', saldo]);
  if (!ing) C.push(['Soporte', (d) => (d.soporte ? 'Sí' : d.sinSoporte ? 'No tiene' : 'Falta')]);
  return `<div class="card"><h3>${tit} <small>${L.length} registro${L.length === 1 ? '' : 's'}</small></h3><div class="tw"><table class="tabla ct-t ct-libro"><thead><tr>${C.map((c) => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>
    ${L.map((d) => `<tr class="${d.anulado ? 'anul' : ''}">${C.map((c) => `<td class="${c[2] || ''}">${c[1](d)}</td>`).join('')}</tr>`).join('')}
    <tr class="totr">${C.map((c, i) => (i === 0 ? '<td colspan="4"><b>Total (sin anulados)</b></td>' : i < 4 ? '' : `<td class="${c[2] || ''}">${c[3] ? `<b>${pesos(T(c[3]))}</b>` : ''}</td>`)).join('')}</tr></tbody></table></div></div>`;
}
function repMovs(a, b) {
  const L = flujos().filter((f) => f.fecha >= a && f.fecha <= b);
  if (!L.length) return '<div class="card"><h3>Movimientos de tesorería</h3><p class="mut">Sin movimientos en el período.</p></div>';
  return `<div class="card"><h3>Movimientos de tesorería <small>${L.length}</small></h3><div class="tw"><table class="tabla ct-t"><thead><tr><th>Fecha</th><th>Detalle</th><th>Cuenta</th><th class="r">Entró</th><th class="r">Salió</th></tr></thead><tbody>
    ${L.map((f) => `<tr class="${f.clase === 'INT' ? 'int' : ''}"><td>${esc(fC(f.fecha))}<small>${esc(f.ref || '')}</small></td><td>${esc(f.det)}${f.sub ? `<small>${esc(f.sub)}</small>` : ''}</td><td>${esc((cuenta(f.cuenta) || {}).nombre || '')}</td><td class="r">${f.valor > 0 ? pesos(f.valor) : ''}</td><td class="r">${f.valor < 0 ? pesos(-f.valor) : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="mut">Las transferencias entre cuentas propias aparecen en las dos cuentas (sale de una y entra a la otra).</p></div>`;
}
function repResumen(a, b) {
  const R = resultados(a, b), corte = b > hoy() ? hoy() : b, P = posicion(corte), cj = caja(a, b);
  const porCobrar = vivos('INGRESO').reduce((s, d) => s + saldo(d), 0), porPagar = vivos('GASTO').reduce((s, d) => s + saldo(d), 0);
  const margen = R.tIng ? Math.round((R.neta / R.tIng) * 100) : null;
  return `<div class="ct-kpis">${kp('Ingresos', pesos(R.tIng), 'antes de IVA')}${kp('Gastos', pesos(r2(R.tCosto + R.tAdmin + R.tFin + R.tImp + R.dep)), 'incluye depreciación')}
      ${kp('Utilidad', pesos(R.neta), margen == null ? '' : margen + '% de los ingresos', R.neta < 0 ? 'neg' : '')}${kp('Disponible al ' + esc(fC(corte)), pesos(P.disponible), 'bancos, caja y billeteras')}</div>
    <div class="ct-kpis ct-k2">${kp('Entró a caja', pesos(cj.ent), '')}${kp('Salió de caja', pesos(cj.sal), '')}${kp('Por cobrar (a hoy)', pesos(porCobrar), '')}${kp('Por pagar (a hoy)', pesos(porPagar + P.socios), P.socios > 0.5 ? pesos(P.socios) + ' a socios' : '')}</div>
    ${bloquesGraficos(a, b, false, true)}`;
}
function verReporte(ks, a, b, txt) {
  K.fijo = { a, b, txt };
  let cuerpo = '';
  try {
    const SEC = {
      resumen: () => repResumen(a, b), resultados: () => htmlDe(iResultados), mensual: () => repMensual(a, b), caja: () => repCaja(a, b),
      libIng: () => repLibro('INGRESO', a, b), libGas: () => repLibro('GASTO', a, b), movs: () => repMovs(a, b), cartera: () => htmlDe(iCartera),
      trabajos: () => htmlDe(iTrabajos), simple: () => htmlDe(iSimple), presupuesto: () => htmlDe(iPresupuesto), activos: () => htmlDe(iActivos) };
    cuerpo = ks.map((k) => `<section class="rp-sec rp-${k}"><h2>${esc(REPS.find((x) => x[0] === k)[1])}</h2>${SEC[k]()}</section>`).join('');
  } finally { K.fijo = null; }
  const ahora = new Date(), quien = (HR.S.user && HR.S.user.nombre) || '';
  const fecha = ahora.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + ahora.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const viejo = document.getElementById('rep-vista'); if (viejo) viejo.remove();
  const v = document.createElement('div'); v.id = 'rep-vista';
  v.innerHTML = `<div class="rep-bar"><b>Vista del reporte</b><span>${esc(txt)} · ${ks.length} sección${ks.length === 1 ? '' : 'es'}</span>
      <button class="btn" data-rp="otro">${ico('lapiz')}Cambiar</button><button class="btn pri" data-rp="imprimir">${ico('pdf')}Imprimir o guardar PDF</button><button class="btn" data-rp="cerrar" aria-label="Cerrar">${ico('x')}<span class="tx">Cerrar</span></button></div>
    <div class="rep-hoja">
      <header class="rp-cab"><svg class="rp-logo" aria-hidden="true"><use href="#logo-app"/></svg><div><div class="rp-marca"><span>HYDRO</span><span class="r">-ROV</span></div><small>Inspección de redes con equipo robotizado</small></div>
        <div class="rp-tit"><b>Informe contable de gestión</b><span>${esc(txt)}</span><small>Generado el ${esc(fecha)}${quien ? ' por ' + esc(quien) : ''}</small></div></header>
      <nav class="rp-ind">${ks.map((k, i) => `<span>${i + 1}. ${esc(REPS.find((x) => x[0] === k)[1])}</span>`).join('')}</nav>
      ${cuerpo}
      <footer class="rp-pie">Cifras de gestión calculadas con lo registrado en HYDRO-ROV Análisis. La contabilidad oficial, las declaraciones y los estados financieros los elabora y firma el contador. · hydro-rov.com</footer></div>`;
  document.body.appendChild(v); document.body.classList.add('con-reporte');
  v.scrollTop = 0;
  v.addEventListener('click', (e) => {
    const x = e.target.closest('[data-rp]'); if (!x) return;
    if (x.dataset.rp === 'cerrar') { v.remove(); document.body.classList.remove('con-reporte'); return; }
    if (x.dataset.rp === 'otro') { v.remove(); document.body.classList.remove('con-reporte'); elegirReportes(); return; }
    const t0 = document.title; document.title = 'HYDRO-ROV - Informe contable - ' + txt.replace(/[\\/:*?"<>|]/g, '-');
    const volver = () => { document.title = t0; removeEventListener('afterprint', volver); };
    addEventListener('afterprint', volver); window.print(); setTimeout(volver, 60000);
  });
}

/* ---------- ingresos y gastos */
function vDocs(clase) {
  const ing = clase === 'INGRESO', f = ing ? K.fIng : K.fGas, q = sinTilde(K.q);
  const L = K.docs.filter((d) => d.clase === clase);
  const enP = L.filter((d) => enPer(d.fecha) && !d.anulado);
  const tot = enP.reduce((s, d) => s + d.total, 0), pag = enP.reduce((s, d) => s + d.pagado - (ing ? 0 : debeSocio(d)), 0);
  const pend = L.filter((d) => !d.anulado).reduce((s, d) => s + saldo(d), 0), aSocios = ing ? 0 : L.reduce((s, d) => s + debeSocio(d), 0), venc = L.filter((d) => estado(d) === 'VENCIDO').reduce((s, d) => s + saldo(d), 0);
  const sinSop = L.filter((d) => !d.anulado && !d.soporte).length;
  const F = L.filter((d) => {
    if (f === 'PEND' && !(porPagarDoc(d) > 0.5)) return false;
    if (f === 'VENCIDO' && estado(d) !== 'VENCIDO') return false;
    if (f === 'PAGADO' && estado(d) !== 'PAGADO') return false;
    if (f === 'ANULADO' && !d.anulado) return false;
    if (f === 'SINSOP' && (d.soporte || d.anulado)) return false;
    if (!ing && K.fCat && d.categoria !== K.fCat) return false;
    if (f !== 'PEND' && f !== 'VENCIDO' && f !== 'SINSOP' && !enPer(d.fecha)) return false;
    return !q || sinTilde([d.id, d.numero, d.tercero, d.nit, d.concepto, d.categoria, d.cotId].join(' ')).includes(q);
  }).sort((x, y) => (x.fecha + x.id < y.fecha + y.id ? 1 : -1));
  const chips = ing ? [['', 'Del período'], ['PEND', 'Por cobrar'], ['VENCIDO', 'Vencidas'], ['PAGADO', 'Pagadas'], ['ANULADO', 'Anuladas']]
    : [['', 'Del período'], ['PEND', 'Por pagar'], ['SINSOP', 'Sin soporte'], ['PAGADO', 'Pagados'], ['ANULADO', 'Anulados']];
  const cats = [...new Set(L.map((d) => d.categoria).filter(Boolean))].sort();
  $('#ct-cuerpo').innerHTML = `${ing ? '' : avisoSinBanco()}<div class="ct-kpis">
      ${kp(ing ? 'Facturado · ' + esc(perTxt()) : 'Gastos · ' + esc(perTxt()), pesos(tot), enP.length + (ing ? ' documento' : ' registro') + (enP.length === 1 ? '' : 's'), 'kpi-ml')}
      ${kp(ing ? 'Recaudado de lo facturado' : 'Pagado (sin deudas)', pesos(pag), tot ? Math.round((pag / tot) * 100) + '%' : '')}
      ${kp(ing ? 'Por cobrar (total)' : 'Por pagar (total)', pesos(pend + aSocios), ing && venc > 0.5 ? `<span class="rojo">${pesos(venc)} vencido</span>` : aSocios > 0.5 ? `<span class="s2">${pesos(aSocios)} préstamos de socios${pend > 0.5 ? ' · ' + pesos(pend) + ' a proveedores' : ''}</span>` : 'todos los períodos')}
      ${ing ? kp('Retenciones que le practicaron', pesos(enP.reduce((s, d) => s + d.retTotal, 0)), 'anticipos a su favor') : kp('Sin soporte', sinSop, sinSop ? 'pendientes de cargar' : 'todo soportado', sinSop ? 'alerta' : '')}</div>
    <div class="tools"><label class="buscar">${ico('buscar')}<input id="ct-q" type="search" placeholder="${ing ? 'Buscar cliente, factura o concepto' : 'Buscar proveedor, concepto o categoría'}" value="${esc(K.q)}" aria-label="Buscar"></label>
      <div class="chips" id="ct-f">${chips.map(([k, l]) => `<button class="chip${f === k ? ' on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      ${!ing && cats.length ? `<select class="inp ct-cat" id="ct-cat" aria-label="Categoría"><option value="">Todas las categorías</option>${cats.map((c) => `<option${c === K.fCat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}<button class="btn sm ct-impb" data-ct="importar" data-clase="${clase}">${ico('subir')}Importar desde Excel</button></div>
    <div id="ct-lista">${F.length ? tablaDocs(F, ing) : `<div class="vacio"><h3>${L.length ? 'Sin resultados' : ing ? 'Aún no hay ingresos' : 'Aún no hay gastos'}</h3><p>${L.length ? 'Cambie el período o el filtro.' : ing ? 'Registre cada factura o cuenta de cobro que emita: así la app lleva la cartera y las retenciones.' : 'Registre cada gasto con la foto o el PDF del soporte. Si no hay soporte, también se puede.'}</p>
      ${L.length ? '' : `<p style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn pri" data-ct="${ing ? 'ingreso' : 'gasto'}">${ico('mas')}${ing ? 'Registrar ingreso' : 'Registrar gasto'}</button><button class="btn" data-ct="importar" data-clase="${clase}">${ico('subir')}Importar desde Excel</button></p>`}</div>`}</div>`;
  const qi = $('#ct-q'); qi.addEventListener('input', () => { K.q = qi.value; const p = qi.selectionStart; vDocs(clase); const n = $('#ct-q'); n.focus(); n.setSelectionRange(p, p); });
  $('#ct-f').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; if (ing) K.fIng = b.dataset.f; else K.fGas = b.dataset.f; vDocs(clase); });
  const cs = $('#ct-cat'); if (cs) cs.addEventListener('change', () => { K.fCat = cs.value; vDocs(clase); });
}
function tablaDocs(F, ing) {
  return `<div class="tw"><table class="tabla resp ct-t"><thead><tr><th>Código</th><th>${ing ? 'Cliente y concepto' : 'Proveedor y concepto'}</th><th class="r">Total</th><th class="r">${ing ? 'Saldo por cobrar' : 'Saldo por pagar'}</th><th>Estado</th><th></th></tr></thead><tbody>
    ${F.map((d) => { const e = estado(d); return `<tr data-doc="${esc(d.id)}" tabindex="0" class="${d.anulado ? 'anul' : ''}">
      <td class="c-cod"><b>${esc(d.id)}</b><small>${esc(fC(d.fecha))}${d.numero ? ' · ' + esc(d.numero) : ''}</small></td>
      <td class="c-cli"><b>${esc(d.tercero)}</b><small>${esc([d.categoria, d.concepto].filter(Boolean).join(' · '))}${d.cotId ? ' · ' + esc(d.cotId) : ''}</small></td>
      <td class="c-val r" data-l="Total"><b>${pesos(d.total)}</b>${d.retTotal ? `<small>neto ${pesos(d.neto)}</small>` : ''}</td>
      <td class="c-sal r" data-l="Saldo"><b class="${porPagarDoc(d) > 0.5 ? '' : 'mut'}">${pesos(ing ? saldo(d) : porPagarDoc(d))}</b>${d.vence && saldo(d) > 0.5 ? `<small>vence ${esc(fC(d.vence))}</small>` : !ing && debeSocio(d) > 0.5 ? `<small>a ${esc(nomSocio(socioDe(d)))}</small>` : ''}</td>
      <td class="c-est"><span class="est ct-${e}">${EST[e]}</span>${!ing && !d.anulado ? (d.soporte ? `<span class="ct-sop ok" title="Con soporte">${ico('clip', 'i mini')}</span>` : `<span class="ct-sop no" title="${d.sinSoporte ? 'Registrado sin soporte' : 'Falta el soporte'}">${ico('clip', 'i mini')}</span>`) : ''}</td>
      <td class="c-acc">${saldo(d) > 0.5 ? `<button type="button" class="btn xs" data-ct="pagar" data-id="${esc(d.id)}">${ing ? 'Recibir pago' : 'Pagar o abonar'}</button>` : !ing && debeSocio(d) > 0.5 ? `<button type="button" class="btn xs" data-ct="abonar-socio" data-id="${esc(d.id)}">Abonar al socio</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------- cuentas y movimientos */
function vCuentas(B) {
  const [a, b] = rango(), todas = flujos();
  const cu = K.cuenta ? cuenta(K.cuenta) : null;
  let L = todas.filter((f) => (!cu || f.cuenta === cu.id));
  const saldoAntes = cu ? r2((cu.fechaIni < a ? cu.saldoIni || 0 : 0) + L.filter((f) => f.fecha < a).reduce((s, f) => s + f.valor, 0)) : 0;
  L = L.filter((f) => f.fecha >= a && f.fecha <= b);
  let corr = saldoAntes;
  const filas = L.map((f) => { corr = r2(corr + f.valor); return Object.assign({ corr }, f); }).reverse();
  if (cu && cu.fechaIni >= a && cu.fechaIni <= b && cu.saldoIni) filas.push({ fecha: cu.fechaIni, det: 'Saldo inicial', sub: '', valor: cu.saldoIni, corr: null, ini: true });
  const tarjeta = (c) => { const s = saldoCuenta(c); return `<button type="button" class="ct-cu${K.cuenta === c.id ? ' on' : ''}${c.activa === false ? ' inact' : ''}" data-cu="${esc(c.id)}">
      <span class="t">${esc(CU_TIPOS[c.tipo] || c.tipo)}${c.ref ? ' · ' + esc(c.ref) : ''}</span><b>${esc(c.nombre)}</b><em class="${s < -0.5 ? 'neg' : ''}">${pesos(s)}</em>
      <small>${c.tipo === 'SOCIO' ? (s < -0.5 ? 'la empresa le debe' : s > 0.5 ? 'el socio tiene plata de la empresa' : 'a paz y salvo') : c.tipo === 'TARJETA' ? (s < -0.5 ? 'deuda de la tarjeta' : 'sin deuda') : 'saldo hoy'}</small>
      <span class="ed" data-ct="cuenta" data-id="${esc(c.id)}" role="button" tabindex="0" aria-label="Editar cuenta">${ico('lapiz', 'i mini')}</span></button>`; };
  B.innerHTML = `${avisoSinBanco()}<div class="ct-cus">${K.cuentas.map(tarjeta).join('')}<button type="button" class="ct-cu nueva" data-ct="cuenta">${ico('mas')}<b>Nueva cuenta</b></button></div>
    <div class="tools"><div class="chips"><button class="chip${!K.cuenta ? ' on' : ''}" data-cu="">Todas las cuentas</button>${cu ? `<button class="chip on" data-cu="${esc(cu.id)}">${esc(cu.nombre)}</button>` : ''}</div>
      <span style="flex:1"></span><button class="btn sm" data-ct="mov">${ico('mas')}Nuevo movimiento</button></div>
    ${filas.length ? `<div class="tw"><table class="tabla resp ct-t ct-lib"><thead><tr><th>Fecha</th><th>Detalle</th>${cu ? '' : '<th>Cuenta</th>'}<th class="r">Entró</th><th class="r">Salió</th>${cu ? '<th class="r">Saldo</th>' : ''}</tr></thead><tbody>
      ${filas.map((f) => `<tr ${f.ref ? `data-${f.mov ? 'mov' : 'doc'}="${esc(f.ref)}" tabindex="0"` : ''} class="${f.clase === 'INT' ? 'int' : ''}"><td class="c-cod"><b>${esc(fC(f.fecha))}</b><small>${esc(f.ref || '')}</small></td>
        <td class="c-cli"><b>${esc(f.det)}</b><small>${esc(f.sub || '')}</small></td>${cu ? '' : `<td class="c-cu" data-l="Cuenta">${esc((cuenta(f.cuenta) || {}).nombre || '')}</td>`}
        <td class="r c-in" data-l="Entró">${f.valor > 0 ? `<b class="ok">${pesos(f.valor)}</b>` : ''}</td><td class="r c-out" data-l="Salió">${f.valor < 0 ? `<b>${pesos(-f.valor)}</b>` : ''}</td>
        ${cu ? `<td class="r c-sal" data-l="Saldo">${f.corr == null ? '' : pesos(f.corr)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
    : `<div class="vacio"><h3>Sin movimientos en ${esc(perTxt().toLowerCase())}</h3><p>Aquí salen los recaudos, los pagos, los aportes, los préstamos y las transferencias.</p></div>`}`;
}

/* ---------- informes */
const INFS = [['resultados', 'Estado de resultados'], ['trabajos', 'Por trabajo'], ['cartera', 'Cartera y por pagar'], ['simple', 'Simple e IVA'], ['presupuesto', 'Presupuesto'], ['activos', 'Equipos y activos']];
function vInformes(B) {
  B.innerHTML = `<div class="chips ct-inf">${INFS.map(([k, l]) => `<button class="chip${K.inf === k ? ' on' : ''}" data-inf="${k}">${l}</button>`).join('')}</div><div id="ct-inf"></div>
    <p class="ct-nota">Cifras de gestión calculadas con lo registrado aquí. La contabilidad oficial, las declaraciones y los estados financieros los elabora y firma el contador.</p>`;
  ({ resultados: iResultados, trabajos: iTrabajos, cartera: iCartera, simple: iSimple, presupuesto: iPresupuesto, activos: iActivos })[K.inf]($('#ct-inf'));
}
const fila = (l, v, cls = '') => `<tr class="${cls}"><td>${l}</td><td class="r">${pesos(v)}</td></tr>`;
function iResultados(X) {
  const [a, b] = rango(), R = resultados(a, b);
  const det = (L) => L.map(([c, v]) => fila('<span class="sang">' + esc(c) + '</span>', v, 'det')).join('');
  X.innerHTML = `<div class="card ct-er"><h3>Estado de resultados · ${esc(perTxt())}</h3><table class="ct-tr">
    ${fila('<b>Ingresos operacionales</b>', R.tIng, 'tot')}${det(R.ingresos)}
    ${fila('<b>(−) Costos directos de operación</b>', R.tCosto, 'tot')}${det(R.G.COSTO)}
    ${fila('<b>= Utilidad bruta</b>', R.bruta, 'sub')}
    ${fila('<b>(−) Gastos de administración y ventas</b>', R.tAdmin, 'tot')}${det(R.G.ADMIN)}
    ${R.dep ? fila('<b>(−) Depreciación de equipos</b>', R.dep, 'tot') : ''}
    ${fila('<b>= Utilidad operacional</b>', R.oper, 'sub')}
    ${R.tFin ? fila('<b>(−) Gastos financieros</b>', R.tFin, 'tot') + det(R.G.FINANCIERO) : ''}
    ${fila('<b>= Utilidad antes de impuestos</b>', R.antes, 'sub')}
    ${fila('<b>(−) Impuestos pagados</b>', R.tImp, 'tot')}${det(R.G.IMPUESTO)}
    ${fila('<b>= Utilidad neta del período</b>', R.neta, 'fin ' + (R.neta < 0 ? 'neg' : ''))}</table>
    <div class="ct-pie">${R.tActivo ? `<span>Compras de equipos: <b>${pesos(R.tActivo)}</b> (van a activos y se deprecian, no restan de una vez).</span>` : ''}
      ${R.retenciones ? `<span>Retenciones que le practicaron los clientes: <b>${pesos(R.retenciones)}</b> (se descuentan del impuesto).</span>` : ''}
      <span>Base de causación: fecha de cada factura o gasto, haya o no pago. ${K.cfg.ivaResp ? 'El IVA de compras deducibles no se cuenta como costo.' : 'El IVA pagado en compras se cuenta como costo (empresa no responsable de IVA).'}</span></div></div>`;
}
function iTrabajos(X) {
  const [a, b] = rango(), cots = (HR.cotIndice ? HR.cotIndice() : []) || [];
  const M = new Map();
  const de = (id) => { if (!M.has(id)) M.set(id, { id, ing: 0, cos: 0, cob: 0, n: 0 }); return M.get(id); };
  K.docs.filter((d) => !d.anulado && enPer(d.fecha)).forEach((d) => { const t = de(d.cotId || ''); if (d.clase === 'INGRESO') { t.ing += d.base; t.cob += saldo(d); } else if (grupoDe(d.categoria) !== 'ACTIVO') t.cos += costo(d); t.n++; });
  const L = [...M.values()].filter((t) => t.id).sort((x, y) => y.ing - x.ing), sin = M.get('');
  X.innerHTML = `<div class="card"><h3>Resultado por trabajo · ${esc(perTxt())}</h3>
    <p class="mut" style="margin:-4px 0 12px">Ingresos y gastos ligados a cada cotización. Al registrar un gasto, elija el trabajo para que cuente aquí.</p>
    ${L.length ? `<div class="tw"><table class="tabla resp ct-t"><thead><tr><th>Trabajo</th><th class="r">Ingresos</th><th class="r">Gastos directos</th><th class="r">Margen</th><th class="r">Por cobrar</th></tr></thead><tbody>
      ${L.map((t) => { const c = cots.find((x) => x.id === t.id), m = r2(t.ing - t.cos); return `<tr><td class="c-cli"><b>${esc(t.id)}</b><small>${esc(c ? c.cliente || '' : '')}</small></td>
        <td class="r" data-l="Ingresos">${pesos(t.ing)}</td><td class="r" data-l="Gastos">${pesos(t.cos)}</td><td class="r" data-l="Margen"><b class="${m < 0 ? 'rojo' : ''}">${pesos(m)}</b>${t.ing ? `<small>${Math.round((m / t.ing) * 100)}%</small>` : ''}</td><td class="r" data-l="Por cobrar">${pesos(t.cob)}</td></tr>`; }).join('')}</tbody></table></div>`
    : '<div class="vacio"><h3>Sin trabajos con movimientos</h3><p>Ligue las facturas y los gastos a su cotización para ver el margen de cada trabajo.</p></div>'}
    ${sin && (sin.ing || sin.cos) ? `<p class="mut" style="margin-top:10px">Sin trabajo asignado: ingresos ${pesos(sin.ing)} · gastos ${pesos(sin.cos)}.</p>` : ''}</div>`;
}
function edades(L, clase) {
  const h = hoy(), B = [['Al día', 0], ['1 a 30 días', 0], ['31 a 60 días', 0], ['61 a 90 días', 0], ['Más de 90 días', 0]], porT = new Map();
  L.filter((d) => d.clase === clase && saldo(d) > 0.5).forEach((d) => {
    const ven = d.vence || masDias(d.fecha, 30), dias = Math.round((D(h) - D(ven)) / 864e5), k = dias <= 0 ? 0 : dias <= 30 ? 1 : dias <= 60 ? 2 : dias <= 90 ? 3 : 4;
    B[k][1] += saldo(d);
    if (!porT.has(d.tercero)) porT.set(d.tercero, [0, 0, 0, 0, 0]); porT.get(d.tercero)[k] += saldo(d);
  });
  return { B, porT };
}
function iCartera(X) {
  const bloque = (clase, tit) => {
    const { B, porT } = edades(vivos(clase), clase), tot = B.reduce((s, x) => s + x[1], 0);
    return `<div class="card"><h3>${tit} <small>${pesos(tot)}</small></h3>
      <div class="ct-edades">${B.map(([l, v], i) => `<div class="e${i}"><span>${l}</span><b>${pesos(v)}</b></div>`).join('')}</div>
      ${porT.size ? `<div class="tw"><table class="tabla resp ct-t"><thead><tr><th>${clase === 'INGRESO' ? 'Cliente' : 'Proveedor'}</th>${B.map(([l]) => `<th class="r">${l}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>
        ${[...porT.entries()].sort((x, y) => y[1].reduce((s, v) => s + v, 0) - x[1].reduce((s, v) => s + v, 0)).map(([t, v]) => `<tr><td class="c-cli"><b>${esc(t)}</b></td>${v.map((x, i) => `<td class="r" data-l="${B[i][0]}">${x ? pesos(x) : ''}</td>`).join('')}<td class="r" data-l="Total"><b>${pesos(v.reduce((s, x) => s + x, 0))}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Nada pendiente.</p>'}</div>`;
  };
  const DS = deudasSocio(), socios = K.cuentas.filter((c) => c.tipo === 'SOCIO' && (DS.porSocio.get(c.id) || 0) > 0.5);
  const bSocios = socios.length ? `<div class="card"><h3>Préstamos de los socios por devolver <small>${pesos(socios.reduce((a, c) => a + DS.porSocio.get(c.id), 0))}</small></h3>
      <p class="mut" style="margin-top:-4px">Gastos que un socio pagó con su dinero para arrancar la empresa. Se le devuelven con las utilidades.</p>
      <div class="tw"><table class="tabla resp ct-t"><thead><tr><th>Socio</th><th>Gastos que pagó</th><th class="r">Se le debe</th></tr></thead><tbody>
      ${socios.map((c) => { const G = vivos('GASTO').filter((d) => debeSocio(d) > 0.5 && (socioDe(d) || {}).id === c.id); return `<tr><td class="c-cli"><b>${esc(nomSocio(c))}</b><small>${esc(c.nombre)}</small></td><td>${G.length} gasto${G.length === 1 ? '' : 's'}<small>${esc(G.slice(0, 3).map((d) => d.tercero).join(', '))}${G.length > 3 ? '…' : ''}</small></td><td class="r"><b>${pesos(DS.porSocio.get(c.id))}</b></td></tr>`; }).join('')}</tbody></table></div></div>` : '';
  X.innerHTML = bloque('INGRESO', 'Cartera por cobrar') + bloque('GASTO', 'Cuentas por pagar a proveedores') + bSocios
    + `<p class="mut" style="margin-top:6px">Las edades se cuentan desde el vencimiento (o 30 días después de la fecha, si no tiene). Este informe es a hoy, no depende del período.</p>`;
}
function iSimple(X) {
  const y = K.fijo ? K.fijo.b.slice(0, 4) : K.modo === 'anio' || K.modo === 'todo' ? (K.modo === 'todo' ? hoy().slice(0, 4) : K.anio) : K.mes.slice(0, 4), t = Number(K.cfg.tarifaRST) || 0;
  const filas = [1, 2, 3, 4, 5, 6].map((b) => {
    const a = `${y}-${String(b * 2 - 1).padStart(2, '0')}-01`, z = finMes(`${y}-${String(b * 2).padStart(2, '0')}`);
    const ing = vivos('INGRESO').filter((d) => d.fecha >= a && d.fecha <= z), gas = vivos('GASTO').filter((d) => d.fecha >= a && d.fecha <= z);
    const rec = flujos().filter((f) => f.clase === 'REC' && f.fecha >= a && f.fecha <= z).reduce((s, f) => s + f.valor, 0);
    const base = ing.reduce((s, d) => s + d.base, 0);
    return { b, nom: MESES[b * 2 - 2].slice(0, 3) + '–' + MESES[b * 2 - 1].slice(0, 3), base, rec, ant: r2((base * t) / 100), ret: ing.reduce((s, d) => s + d.retTotal, 0),
      ivaG: ing.reduce((s, d) => s + d.iva, 0), ivaD: gas.filter((d) => d.deducible).reduce((s, d) => s + d.iva, 0),
      imp: gas.filter((d) => grupoDe(d.categoria) === 'IMPUESTO').reduce((s, d) => s + costo(d), 0) };
  });
  const T = (k) => filas.reduce((s, f) => s + f[k], 0);
  X.innerHTML = `<div class="card"><h3>Régimen Simple e IVA · ${y}</h3>
    <p class="mut" style="margin:-4px 0 12px">${t ? `Anticipo estimado con la tarifa de ${String(t).replace('.', ',')}% sobre los ingresos brutos del bimestre (Ajustes).` : 'Ponga la tarifa del Simple en Ajustes para estimar los anticipos bimestrales.'} El contador confirma tarifas, fechas y formularios.</p>
    <div class="tw"><table class="tabla resp ct-t"><thead><tr><th>Bimestre</th><th class="r">Ingresos brutos</th><th class="r">Recaudado</th><th class="r">Anticipo Simple (estimado)</th><th class="r">Retenciones a favor</th>${K.cfg.ivaResp ? '<th class="r">IVA generado</th><th class="r">IVA descontable</th>' : ''}<th class="r">Impuestos pagados</th></tr></thead><tbody>
    ${filas.map((f) => `<tr><td class="c-cli"><b>${f.b}</b><small>${f.nom}</small></td><td class="r" data-l="Ingresos">${pesos(f.base)}</td><td class="r" data-l="Recaudado">${pesos(f.rec)}</td><td class="r" data-l="Anticipo"><b>${t ? pesos(f.ant) : '—'}</b></td><td class="r" data-l="Retenciones">${pesos(f.ret)}</td>
      ${K.cfg.ivaResp ? `<td class="r" data-l="IVA generado">${pesos(f.ivaG)}</td><td class="r" data-l="IVA descontable">${pesos(f.ivaD)}</td>` : ''}<td class="r" data-l="Pagados">${pesos(f.imp)}</td></tr>`).join('')}
    <tr class="totr"><td><b>Año</b></td><td class="r" data-l="Ingresos"><b>${pesos(T('base'))}</b></td><td class="r" data-l="Recaudado"><b>${pesos(T('rec'))}</b></td><td class="r" data-l="Anticipo"><b>${t ? pesos(T('ant')) : '—'}</b></td><td class="r" data-l="Retenciones"><b>${pesos(T('ret'))}</b></td>
      ${K.cfg.ivaResp ? `<td class="r" data-l="IVA generado"><b>${pesos(T('ivaG'))}</b></td><td class="r" data-l="IVA descontable"><b>${pesos(T('ivaD'))}</b></td>` : ''}<td class="r" data-l="Pagados"><b>${pesos(T('imp'))}</b></td></tr></tbody></table></div></div>`;
}
function iPresupuesto(X) {
  const [a, b] = rango(), n = mesesPer(), P = K.cfg.presupuesto || {}, gas = vivos('GASTO').filter((d) => d.fecha >= a && d.fecha <= b);
  const real = (c) => gas.filter((d) => d.categoria === c).reduce((s, d) => s + costo(d), 0);
  const cats = [...new Set([...Object.keys(P), ...gas.map((d) => d.categoria)])].filter((c) => c && grupoDe(c) !== 'ACTIVO');
  const L = cats.map((c) => ({ c, p: (P[c] || 0) * n, r: real(c) })).sort((x, y) => y.p - x.p || y.r - x.r);
  X.innerHTML = `<div class="card"><h3>Presupuesto contra lo ejecutado · ${esc(perTxt())}</h3>
    <p class="mut" style="margin:-4px 0 12px">Presupuesto mensual por categoría (Ajustes) × ${n} mes${n === 1 ? '' : 'es'}.</p>
    ${L.length ? `<div class="ct-pres">${L.map((x) => { const pct = x.p ? Math.round((x.r / x.p) * 100) : null; return `<div class="ct-pr"><div class="h"><b>${esc(x.c)}</b><span>${pesos(x.r)} de ${x.p ? pesos(x.p) : 'sin presupuesto'}</span></div>
      <i><b style="width:${pct == null ? 100 : Math.min(100, pct)}%" class="${pct == null ? 'sin' : pct > 100 ? 'pasa' : pct > 85 ? 'casi' : ''}"></b></i><small>${pct == null ? 'sin presupuesto asignado' : pct + '% ejecutado' + (pct > 100 ? ' · excedido en ' + pesos(x.r - x.p) : '')}</small></div>`; }).join('')}</div>`
    : `<div class="vacio"><h3>Sin presupuesto</h3><p>En Ajustes ponga cuánto espera gastar al mes en cada categoría.</p><p style="margin-top:12px"><button class="btn" data-tab="ajustes">Ir a Ajustes</button></p></div>`}</div>`;
}
function iActivos(X) {
  const h = hoy(), L = vivos('GASTO').filter((d) => d.activo && d.activo.vida > 0);
  X.innerHTML = `<div class="card"><h3>Equipos y activos</h3><p class="mut" style="margin:-4px 0 12px">Compras registradas en «Compra de equipos y activos» con vida útil. Depreciación en línea recta por meses.</p>
    ${L.length ? `<div class="tw"><table class="tabla resp ct-t"><thead><tr><th>Activo</th><th class="r">Costo</th><th class="r">Vida útil</th><th class="r">Depreciación mensual</th><th class="r">Depreciado a hoy</th><th class="r">Valor en libros</th></tr></thead><tbody>
      ${L.map((d) => { const c = costo(d), dep = Math.min(c, depreciacionDe(d, h)); return `<tr data-doc="${esc(d.id)}" tabindex="0"><td class="c-cli"><b>${esc(d.activo.nombre || d.concepto || d.tercero)}</b><small>${esc(d.id)} · ${esc(fC(d.fecha))}</small></td>
        <td class="r" data-l="Costo">${pesos(c)}</td><td class="r" data-l="Vida útil">${d.activo.vida} meses</td><td class="r" data-l="Mensual">${pesos(c / d.activo.vida)}</td><td class="r" data-l="Depreciado">${pesos(dep)}</td><td class="r" data-l="En libros"><b>${pesos(c - dep)}</b></td></tr>`; }).join('')}</tbody></table></div>`
    : '<div class="vacio"><h3>Sin activos registrados</h3><p>Cuando compren el robot, baterías o el computador, regístrelo como gasto en «Compra de equipos y activos» con su vida útil.</p></div>'}</div>`;
}
function depreciacionDe(d, hasta) { const n = Math.max(0, Math.min(d.activo.vida, mesesEntre(d.fecha, hasta))); return (costo(d) / d.activo.vida) * n; }

/* ---------- ajustes */
function vAjustes(B) {
  const c = K.cfg, P = c.presupuesto || {};
  B.innerHTML = `<div class="ct-g2">
    <section class="card"><h3>Impuestos</h3><div class="frm">
      <label class="campo w2"><span>Tarifa del Régimen Simple (%)</span><input id="aj-rst" inputmode="decimal" value="${esc(c.tarifaRST ? String(c.tarifaRST).replace('.', ',') : '')}" placeholder="Ej.: 3,5"></label>
      <label class="campo w2"><span>Tarifa de IVA (%)</span><input id="aj-ivat" inputmode="decimal" value="${esc(String(c.ivaTarifa || 19))}"></label>
      <label class="chk w4"><input type="checkbox" id="aj-iva"${c.ivaResp ? ' checked' : ''}><span>La empresa es responsable de IVA (el IVA de las compras deducibles no se cuenta como costo)</span></label>
      <label class="campo w2"><span>Razón social (para el Excel)</span><input id="aj-emp" value="${esc(c.empresa || 'HYDRO-ROV S.A.S.')}"></label>
      <label class="campo w2"><span>NIT</span><input id="aj-nit" value="${esc(c.nit || '')}"></label></div>
      <p class="mut">La tarifa del Simple depende del grupo de actividad y de los ingresos del año: confírmela con el contador.</p></section>
    <section class="card"><h3>Categorías propias</h3><p class="mut" style="margin:-4px 0 10px">Se suman a las categorías de gasto que trae la app.</p>
      <div id="aj-cats">${(c.catsGasto || []).map((x, i) => catFila(x, i)).join('')}</div>
      <button type="button" class="btn sm" data-ct="cat-mas">${ico('mas')}Agregar categoría</button></section></div>
    <section class="card"><h3>Presupuesto mensual por categoría</h3><p class="mut" style="margin:-4px 0 12px">Cuánto esperan gastar al mes. Deje vacío lo que no quiera controlar.</p>
      <div class="ct-presf">${catsG().filter((x) => x[1] !== 'ACTIVO').map(([n]) => `<label class="campo"><span>${esc(n)}</span><input data-pres="${esc(n)}" inputmode="numeric" value="${P[n] ? miles(P[n]) : ''}" placeholder="$0"></label>`).join('')}</div></section>
    <div class="ct-guardar"><button class="btn pri" data-ct="aj-guardar">Guardar ajustes</button></div>`;
}
const catFila = (x, i) => `<div class="ct-catf" data-i="${i}"><input class="inp" data-cn value="${esc(x.n)}" placeholder="Nombre de la categoría" aria-label="Nombre"><select class="inp" data-cg aria-label="Grupo">${Object.entries(GRUPOS).map(([k, l]) => `<option value="${k}"${k === x.g ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="btn xs fant peligro" data-ct="cat-quitar" aria-label="Quitar">${ico('x')}</button></div>`;
async function guardarAjustes() {
  const P = {}; $$('[data-pres]').forEach((i) => { const v = num(i.value); if (v > 0) P[i.dataset.pres] = v; });
  const cfg = { tarifaRST: num($('#aj-rst').value), ivaTarifa: num($('#aj-ivat').value) || 19, ivaResp: $('#aj-iva').checked, empresa: $('#aj-emp').value.trim(), nit: $('#aj-nit').value.trim(), presupuesto: P,
    catsGasto: $$('.ct-catf').map((f) => ({ n: f.querySelector('[data-cn]').value.trim(), g: f.querySelector('[data-cg]').value })).filter((x) => x.n), catsIngreso: K.cfg.catsIngreso || [] };
  try { const r = await HR.apiOk('contCfg', { cfg }); K.cfg = r.cfg; HR.toast('Ajustes guardados.', 'ok'); pintar(); } catch (e) { HR.toast(esc(e.message), 'err'); }
}

/* ============================================================ formularios */
const opt = (o, sel) => Object.entries(o).map(([k, l]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
const optCuentas = (sel, filtro = () => true) => K.cuentas.filter((c) => (c.activa !== false || c.id === sel) && filtro(c)).map((c) => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('');
const terceros = (clase) => [...new Map(K.docs.filter((d) => !clase || d.clase === clase).map((d) => [d.tercero, d.nit])).entries()];
const optCots = (sel) => ((HR.cotIndice ? HR.cotIndice() : []) || []).filter((c) => c.estado !== 'NO_APROBADA' || c.id === sel).map((c) => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.id + ' · ' + (c.cliente || ''))}</option>`).join('');
/* IVA (1.13.4): se escribe UN valor y se dice cómo viene el IVA; la app calcula el valor antes de IVA y el IVA.
   NO = no tiene IVA · INCL = el valor ya incluye el IVA · MAS = el IVA se suma al valor · MANUAL = se escribe el IVA */
const tarifaG = () => Number(K.cfg.ivaTarifa) || 19;
const ivaOpciones = () => { const t = tarifaG(); return [['NO', 'No tiene IVA'], ['INCL-' + t, `Ya incluye IVA del ${t} %`], ['INCL-5', 'Ya incluye IVA del 5 %'], ['MAS-' + t, `Más IVA del ${t} % (se suma)`], ['MAS-5', 'Más IVA del 5 % (se suma)'], ['MANUAL', 'Escribir el valor del IVA']]; };
function calcIva(valor, modo, pct, ivaManual) {
  valor = Number(valor) || 0; pct = Number(pct) || 0;
  if (modo === 'INCL' && pct > 0) { const base = r2(valor / (1 + pct / 100)); return { base, iva: r2(valor - base) }; }
  if (modo === 'MAS' && pct > 0) return { base: valor, iva: Math.round((valor * pct) / 100) };
  if (modo === 'MANUAL') return { base: valor, iva: Number(ivaManual) || 0 };
  return { base: valor, iva: 0 };
}
/* cómo se muestra un registro ya guardado: si se registró «con IVA incluido», el valor es el total; si no, la base */
function ivaDe(d) {
  if (d.ivaModo === 'INCL') return { sel: 'INCL-' + (d.ivaPct || tarifaG()), valor: r2((d.base || 0) + (d.iva || 0)) };
  if (d.ivaModo === 'MAS') return { sel: 'MAS-' + (d.ivaPct || tarifaG()), valor: d.base || 0 };
  if (!(d.iva > 0.5)) return { sel: 'NO', valor: d.base || 0 };
  return { sel: 'MANUAL', valor: d.base || 0 };
}
const money = (k, v, l, extra = '') => `<label class="campo ${extra}"><span>${l}</span><input data-m="${k}" inputmode="decimal" value="${v ? milesC(v) : ''}" placeholder="$0"></label>`;
const deEmpresa = (c) => c.tipo !== 'SOCIO' && c.activa !== false;
const hayCuentaEmpresa = () => K.cuentas.some(deEmpresa);
const cuentaEmpresa = () => { const L = K.cuentas.filter(deEmpresa); return ((L.find((c) => c.tipo === 'BANCO') || L[0]) || {}).id || ''; };
function socioDefecto() {   // el bolsillo de quien está registrando, si es socio
  const act = K.cuentas.filter((x) => x.activa !== false && x.tipo === 'SOCIO'), yo = apellido(((HR.S || {}).user || {}).nombre || '');
  return ((yo && act.find((x) => apellido(x.socio || x.nombre.replace(/^Bolsillo\s+/i, '')) === yo)) || act[0] || {}).id || '';
}
function cuentaDefecto(socio) {
  const act = K.cuentas.filter((x) => x.activa !== false), yo = apellido(((HR.S || {}).user || {}).nombre || '');
  const mio = act.find((x) => x.tipo === 'SOCIO' && yo && apellido(x.socio || x.nombre.replace(/^Bolsillo\s+/i, '')) === yo);
  const banco = act.find((x) => x.tipo === 'BANCO') || act.find((x) => x.tipo === 'CAJA' || x.tipo === 'BILLETERA');
  const c = socio ? (banco || mio || act.find((x) => x.tipo === 'SOCIO')) : (banco || mio);
  return (c || act[0] || {}).id || '';
}

function abrirDoc(d0) {
  const nuevo = !d0.id, d = JSON.parse(JSON.stringify(d0)), ing = d.clase === 'INGRESO';
  d.ret = d.ret || {};
  if (!K.cuentas.length) { asegurarCuentas().then(() => abrirDoc(d0)).catch((err) => HR.toast(esc(err.message), 'err')); return; }
  const cats = ing ? catsI().map((c) => `<option${c === d.categoria ? ' selected' : ''}>${esc(c)}</option>`).join('')
    : Object.entries(GRUPOS).map(([g, l]) => `<optgroup label="${esc(l)}">${catsG().filter((x) => x[1] === g).map(([n]) => `<option${n === d.categoria ? ' selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('');
  const T = terceros(d.clase), IV0 = ivaDe(d);
  const md = abrirModal(`<div class="mh"><h3>${nuevo ? (ing ? 'Registrar ingreso' : 'Registrar gasto') : esc(d.id) + (d.anulado ? ' · anulado' : '')}</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb ct-form">${nuevo ? `<button type="button" class="ct-imp-atajo" data-x="a-importar">${ico('subir')}<span>¿Son varios ${ing ? 'ingresos' : 'gastos'}? <b>Descargue el formato de Excel e impórtelos todos a la vez</b></span></button>` : ''}
      <div class="ct-sopz" id="sop-z">${sopZona(d, null, ing)}</div>
      <div class="frm">
        <label class="campo"><span>Fecha</span><input type="date" data-k="fecha" value="${esc(d.fecha)}"></label>
        <label class="campo w2"><span>${ing ? 'Cliente' : 'Proveedor o a quién se le pagó'}</span><input data-k="tercero" list="dl-ter" value="${esc(d.tercero)}" autocomplete="off"><datalist id="dl-ter">${T.map(([t]) => `<option value="${esc(t)}">`).join('')}</datalist></label>
        <label class="campo"><span>NIT o cédula</span><input data-k="nit" value="${esc(d.nit)}"></label>
        <label class="campo w2"><span>Categoría</span><select data-k="categoria">${cats}</select></label>
        <label class="campo w2"><span>Trabajo o cotización (opcional)</span><select data-k="cotId"><option value="">— ninguno —</option>${optCots(d.cotId)}</select></label>
        <label class="campo w4"><span>Concepto</span><input data-k="concepto" value="${esc(d.concepto)}" placeholder="${ing ? 'Ej.: Inspección CCTV de 658 m de red' : 'Ej.: Gasolina para la inspección en La Aurora'}"></label>
        <label class="campo${ing ? ' w2' : ''}"><span>${ing ? 'No. de factura o cuenta de cobro' : 'No. de factura'}</span><input data-k="numero" value="${esc(d.numero)}"></label>
        ${!ing ? `<label class="campo"><span>Tipo de soporte</span><select data-k="tipoSoporte">${opt(SOP, d.tipoSoporte)}</select></label>` : ''}
        ${money('valor', IV0.valor, ing ? 'Valor de la factura' : 'Valor pagado o de la factura', 'w2')}
        <label class="campo w2"><span>IVA</span><select data-k="ivaSel">${ivaOpciones().map(([v, l]) => `<option value="${v}"${v === IV0.sel ? ' selected' : ''}>${esc(l)}</option>`).join('')}${ivaOpciones().some(([v]) => v === IV0.sel) ? '' : `<option value="${esc(IV0.sel)}" selected>${esc(IV0.sel.replace('INCL-', 'Ya incluye IVA del ').replace('MAS-', 'Más IVA del '))} %</option>`}</select></label>
        ${money('iva', IV0.sel === 'MANUAL' ? d.iva : 0, 'Valor del IVA', 'ct-ivam' + (IV0.sel === 'MANUAL' ? '' : ' hide'))}
      </div>
      <div class="ct-ret${(d.ret.fuente || d.ret.iva || d.ret.ica || d.ret.estampillas || d.ret.otras || d.otros) ? ' open' : ''}"><button type="button" class="ct-retb" data-x="ret">${ing ? 'Retenciones y descuentos que le hace el cliente' : 'Otros impuestos y retenciones'}</button>
        <div class="frm">${!ing ? money('otros', d.otros, 'Impoconsumo u otros impuestos') : ''}${money('r.fuente', d.ret.fuente, 'Retención en la fuente')}${money('r.iva', d.ret.iva, 'ReteIVA')}${money('r.ica', d.ret.ica, 'ReteICA')}
          ${ing ? money('r.estampillas', d.ret.estampillas, 'Estampillas') : ''}${money('r.otras', d.ret.otras, 'Otras deducciones')}</div></div>
      <div class="ct-tot" id="ct-tot"></div>
      ${!ing ? `<div id="ct-act" class="frm${grupoDe(d.categoria) === 'ACTIVO' ? '' : ' hide'}"><label class="campo w2"><span>Nombre del equipo o activo</span><input data-k="act.nombre" value="${esc((d.activo || {}).nombre || '')}" placeholder="Ej.: Robot VEVOR WR030-60"></label>
        <label class="campo w2"><span>Vida útil (meses)</span><input data-k="act.vida" inputmode="numeric" value="${esc(String((d.activo || {}).vida || 60))}"></label></div>` : ''}
      ${nuevo ? `<div class="ct-pagoi"><div class="lb">${ing ? '¿Ya se recibió el pago?' : '¿Cómo se pagó?'}</div><div class="chips seg${ing ? '' : ' ct-forma3'}" id="ct-forma">${ing
          ? '<button type="button" class="chip" data-forma="contado">Ya se recibió el pago</button><button type="button" class="chip" data-forma="credito">Queda por cobrar</button>'
          : `<button type="button" class="chip" data-forma="contado"${hayCuentaEmpresa() ? '' : ' disabled title="Aún no hay cuenta de la empresa (banco, caja o billetera)"'}>Pagó la empresa</button><button type="button" class="chip" data-forma="socio">Lo pagó un socio</button><button type="button" class="chip" data-forma="credito">Por pagar al proveedor</button>`}</div>
        <div class="frm" id="ct-fc"><label class="campo w2"><span>${ing ? 'Cuenta donde entró' : 'Pagado desde la cuenta'}</span><select data-p="cuenta">${ing ? optCuentas(cuentaDefecto(false)) : optCuentas(cuentaEmpresa(), deEmpresa)}</select></label><label class="campo w2"><span>Fecha del pago</span><input type="date" data-p="fecha" value="${esc(d.fecha)}"></label></div>
        ${ing ? '' : `<div class="frm" id="ct-fs"><label class="campo w2"><span>Socio que puso el dinero</span><select data-p="socio">${optCuentas(socioDefecto(), (c) => c.tipo === 'SOCIO')}</select></label><label class="campo w2"><span>Fecha en que lo pagó</span><input type="date" data-p="fecha-s" value="${esc(d.fecha)}"></label>
          <div class="campo w4"><span>¿Se le debe devolver?</span><div class="chips seg ct-deb" id="ct-deb"><button type="button" class="chip on" data-deb="si">Sí, es un préstamo</button><button type="button" class="chip" data-deb="no">No, es un aporte</button></div></div>
          <p class="ayuda-c w4" style="margin:0" id="ct-debh"></p></div>`}
        <div class="frm" id="ct-fv"><label class="campo w2"><span>Vence</span><input type="date" data-k="vence" value="${esc(d.vence || masDias(d.fecha, 30))}"></label></div></div>`
      : `<div class="frm"><label class="campo w2"><span>Vence</span><input type="date" data-k="vence" value="${esc(d.vence || '')}"></label></div>
        <div class="ct-pagos"><h4>${ing ? 'Pagos recibidos' : 'Pagos hechos'} <small>${pesos(d.pagado)} de ${pesos(d.neto)}</small></h4>
        ${!ing && debeSocio(d) > 0.5 ? `<div class="ct-debe"><span><b>Préstamo de ${esc(nomSocio(socioDe(d)))}: se le debe ${pesos(debeSocio(d))}</b><small>Lo pagó con su dinero para la empresa; se le devuelve con las utilidades, en uno o varios abonos.</small></span><button type="button" class="btn xs" data-x="reembolsar">Abonar al socio</button></div>` : ''}
        ${(d.pagos || []).map((p) => `<div class="ct-pg"><span><b>${pesos(p.valor)}</b><small>${esc(fC(p.fecha))} · ${esc(pagoTxt(p))}${p.ref ? ' · ' + esc(p.ref) : ''}</small></span><button type="button" class="btn xs" data-x="pago-editar" data-p="${esc(p.id)}">${ico('lapiz')}<span class="tx">Editar</span></button><button type="button" class="btn xs fant peligro" data-x="pago-quitar" data-p="${esc(p.id)}" aria-label="Quitar pago">${ico('x')}</button></div>`).join('') || '<p class="mut">Sin pagos todavía.</p>'}
        ${saldo(d) > 0.5 && !d.anulado ? `<button type="button" class="btn sm" data-x="pagar">${ico('mas')}${ing ? 'Registrar pago recibido' : 'Registrar pago o abono'}</button>` : ''}</div>`}
      <label class="campo"><span>Notas</span><textarea data-k="nota" rows="2">${esc(d.nota || '')}</textarea></label>
      ${!nuevo ? `<label class="chk"><input type="checkbox" data-k="anulado"${d.anulado ? ' checked' : ''}><span>Anulado (no cuenta en informes; se conserva el registro)</span></label>` : ''}
      ${!nuevo ? `<p class="mut ct-aud">Creado por ${esc(d.creadoPor || '')} · ${esc(HR.fFecha(d.creado))}${d.actPor ? ' · última edición ' + esc(d.actPor) : ''}</p>` : ''}
    </div>
    <div class="mf">${nuevo ? '' : `<button class="btn peligro ct-del" data-x="eliminar" aria-label="Eliminar">${ico('basura')}<span class="tx">Eliminar</span></button><span style="flex:1"></span>`}<button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="guardar">${nuevo ? 'Guardar' : 'Guardar cambios'}</button></div>`);
  md.classList.add('ct-md');
  const st = { archivo: null, aporte: false, forma: ing ? 'credito' : hayCuentaEmpresa() ? 'contado' : K.cuentas.some((c) => c.tipo === 'SOCIO') ? 'socio' : 'credito' };
  const deb = () => { md.querySelectorAll('[data-deb]').forEach((b) => b.classList.toggle('on', (b.dataset.deb === 'no') === st.aporte)); const h = md.querySelector('#ct-debh'); if (h) h.innerHTML = st.aporte ? 'Queda como <b>aporte del socio a la empresa</b>: el gasto queda pagado y no se le devuelve.' : 'Queda como <b>préstamo del socio a la empresa</b>, por pagar: se le devuelve con las utilidades (Cuentas y movimientos → Reembolso a un socio).'; };
  if (ing && !K.cuentas.length) { const c = md.querySelector('[data-forma="contado"]'); if (c) c.disabled = true; }
  const leer = () => {
    md.querySelectorAll('[data-k]').forEach((i) => { const k = i.dataset.k; if (k.startsWith('act.')) return; d[k] = i.type === 'checkbox' ? i.checked : i.value; });
    md.querySelectorAll('[data-m]').forEach((i) => { const k = i.dataset.m, v = num(i.value); if (k.startsWith('r.')) d.ret[k.slice(2)] = v; else d[k] = v; });
    if (!ing) {
      d.activo = grupoDe(d.categoria) === 'ACTIVO' ? { nombre: md.querySelector('[data-k="act.nombre"]').value, vida: Math.round(num(md.querySelector('[data-k="act.vida"]').value)) || 60 } : null;
      const s = md.querySelector('#sop-sin'); d.sinSoporte = !!(s && s.checked); const m = md.querySelector('#sop-mot'); d.motivoSin = m ? m.value : '';
    }
    const [modo, pct] = String(d.ivaSel || 'NO').split('-'); delete d.ivaSel;
    const c = calcIva(d.valor, modo, pct, d.iva); delete d.valor;
    d.base = c.base; d.iva = c.iva; d.ivaModo = modo; d.ivaPct = Number(pct) || 0;
    d.otros = d.otros || 0;
    const r = d.ret; d.total = r2(d.base + d.iva + d.otros); d.retTotal = r2((r.fuente || 0) + (r.iva || 0) + (r.ica || 0) + (r.estampillas || 0) + (r.otras || 0)); d.neto = r2(d.total - d.retTotal);
    return d;
  };
  const totales = () => { leer(); $('#ct-tot').innerHTML = `<span>Antes de IVA <b>${pesos(d.base)}</b></span><span>IVA <b>${pesos(d.iva)}</b></span>${d.otros ? `<span>Otros impuestos <b>${pesos(d.otros)}</b></span>` : ''}<span>Total <b>${pesos(d.total)}</b></span>${d.retTotal ? `<span>Retenciones <b>−${pesos(d.retTotal)}</b></span><span class="n">${ing ? 'Neto a recibir' : 'Neto a pagar'} <b>${pesos(d.neto)}</b></span>` : ''}`; };
  const forma = () => { md.querySelectorAll('[data-forma]').forEach((b) => b.classList.toggle('on', b.dataset.forma === st.forma)); const c = md.querySelector('#ct-fc'), v = md.querySelector('#ct-fv'), so = md.querySelector('#ct-fs'); if (c) c.classList.toggle('hide', st.forma !== 'contado'); if (so) so.classList.toggle('hide', st.forma !== 'socio'); if (v) v.classList.toggle('hide', st.forma !== 'credito'); };
  totales(); forma(); deb();
  md.addEventListener('input', (e) => { if (e.target.matches('[data-m]')) totales(); if (e.target.matches('[data-k="fecha"]')) { ['fecha', 'fecha-s'].forEach((k) => { const p = md.querySelector(`[data-p="${k}"]`); if (p) p.value = e.target.value; }); } });
  md.addEventListener('change', (e) => {
    if (e.target.matches('[data-m]')) { const v = num(e.target.value); e.target.value = v ? milesC(v) : ''; totales(); }
    if (e.target.matches('[data-k="ivaSel"]')) { md.querySelector('.ct-ivam').classList.toggle('hide', e.target.value !== 'MANUAL'); totales(); }
    if (e.target.matches('[data-k="categoria"]') && !ing) md.querySelector('#ct-act').classList.toggle('hide', grupoDe(e.target.value) !== 'ACTIVO');
    if (e.target.matches('[data-k="tercero"]')) { const t = T.find(([n]) => n === e.target.value); const nit = md.querySelector('[data-k="nit"]'); if (t && !nit.value) nit.value = t[1] || ''; }
    if (e.target.id === 'sop-file') {
      const f = e.target.files[0]; if (!f) return;
      st.archivo = f; md.querySelector('#sop-z').innerHTML = sopZona(d, f, ing);
    }
    if (e.target.id === 'sop-sin') md.querySelector('#sop-motf').classList.toggle('hide', !e.target.checked);
  });
  md.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-forma]'); if (f) { st.forma = f.dataset.forma; forma(); return; }
    const db = e.target.closest('[data-deb]'); if (db) { st.aporte = db.dataset.deb === 'no'; deb(); return; }
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'cerrar') return cerrarModal();
    if (x === 'pago-editar') { const p = (d.pagos || []).find((y) => y.id === b.dataset.p); if (p) editarPago(d0, p); return; }
    if (x === 'a-importar') { cerrarModal(); return importar(d.clase); }
    if (x === 'ret') { b.parentNode.classList.toggle('open'); return; }
    if (x === 'sop-ver') return verSoporte(d.id);
    if (x === 'sop-otro') { md.querySelector('#sop-file').click(); return; }
    if (x === 'sop-quitar') { if (!(await confirmar('Quitar el soporte', 'El archivo se envía a la papelera de Drive.', 'Quitar', true))) { abrirDoc(d0); return; } try { const r = await HR.apiOk('contSoporteQuitar', { id: d.id }); const o = K.docs.find((y) => y.id === d.id); o.soporte = null; o.ver = r.ver; abrirDoc(o); pintar(); } catch (err) { HR.toast(esc(err.message), 'err'); } return; }
    if (x === 'pagar') { cerrarModal(); return pagar(d.id); }
    if (x === 'reembolsar') { cerrarModal(); return abonarSocio(d.id); }
    if (x === 'pago-quitar') { try { const r = await HR.apiOk('contPagoQuitar', { id: d.id, pagoId: b.dataset.p }); reemplazar(K.docs, r.doc); abrirDoc(r.doc); pintar(); } catch (err) { HR.toast(esc(err.message), 'err'); } return; }
    if (x === 'eliminar') return eliminar(d);
    if (x === 'guardar') {
      leer();
      if (!d.tercero.trim()) return HR.toast(ing ? 'Escriba el cliente.' : 'Escriba el proveedor.', 'err');
      if (!(d.base > 0)) return HR.toast('Escriba el valor.', 'err');
      if (!nuevo && d.pagado > d.neto + 1) {   // bajó el valor y ya había pagos: se ofrece ajustar el pago en vez de bloquear
        const unico = (d.pagos || []).length === 1;
        if (!unico) return HR.toast(`Los pagos registrados (${pesos(d.pagado)}) superan el nuevo neto (${pesos(d.neto)}). Quite primero el pago que sobra.`, 'err', 8000);
        if (!(await confirmar('Ajustar el pago', `El pago registrado es de <b>${pesos(d.pagado)}</b> y el nuevo valor a pagar es <b>${pesos(d.neto)}</b>. ¿Ajusto el pago a ${pesos(d.neto)}?`, 'Ajustar y guardar'))) { abrirDoc(d0); return; }
        try { const r = await HR.apiOk('contDoc', { doc: d, ajustarPago: true }); reemplazar(K.docs, r.doc); pintar(); HR.toast(`<b>${esc(r.doc.id)}</b> guardado y pago ajustado.`, 'ok'); }
        catch (err) { HR.toast(esc(err.message), 'err'); abrirDoc(d0); }
        return;
      }
      if (!ing && nuevo && !st.archivo && !d.sinSoporte) return HR.toast('Cargue la foto o el PDF del soporte, o marque «Registrar sin soporte».', 'err');
      const q = { doc: Object.assign({}, d, { vence: nuevo && st.forma !== 'credito' ? '' : d.vence }) };
      if (nuevo && st.forma === 'contado') { q.pagoInicial = { fecha: md.querySelector('[data-p="fecha"]').value || d.fecha, cuenta: md.querySelector('[data-p="cuenta"]').value, valor: d.neto }; if (!q.pagoInicial.cuenta) return HR.toast('Elija la cuenta de la empresa desde la que se pagó.', 'err'); }
      if (nuevo && st.forma === 'socio') { const so = md.querySelector('[data-p="socio"]').value; if (!so) return HR.toast('Elija el socio que puso el dinero.', 'err'); q.pagoInicial = { fecha: md.querySelector('[data-p="fecha-s"]').value || d.fecha, cuenta: so, valor: d.neto, aporte: st.aporte }; }
      b.disabled = true;
      const pr = HR.progreso('Guardando…'); pr.set(0.3);
      try {
        const r = await HR.apiOk('contDoc', q); const doc = r.doc;
        reemplazar(K.docs, doc); cerrarModal(); pintar();
        HR.toast(`<b>${esc(doc.id)}</b> ${nuevo ? 'registrado' : 'guardado'}${r.avisados ? ' · se avisó al otro creador' : ''}${st.archivo ? ' · subiendo el soporte a Drive…' : ''}.`, 'ok');
        if (st.archivo) soporteDeFondo(doc.id, st.archivo);   // 1.13.7: el soporte sube después de cerrar, sin hacer esperar
      } catch (err) {
        if (/modificó/.test(err.message)) { HR.toast(esc(err.message), 'err'); await cargar(); cerrarModal(); pintar(); } else HR.toast(esc(err.message), 'err');
        b.disabled = false;
      } finally { pr.fin(); }
    }
  });
}
function sopZona(d, archivo, ing) {
  if (archivo) return `<div class="ct-sopok">${ico('clip')}<span><b>${esc(archivo.name)}</b><small>${Math.round(archivo.size / 1024)} KB · se sube al guardar</small></span><button type="button" class="btn xs" data-x="sop-otro">Cambiar</button><input type="file" id="sop-file" accept="image/*,application/pdf" hidden></div>`;
  if (d.soporte) return `<div class="ct-sopok">${ico('clip')}<span><b>${esc(d.soporte.nombre)}</b><small>${d.soporte.mime === 'application/pdf' ? 'PDF' : 'Foto'} · en Drive</small></span><button type="button" class="btn xs" data-x="sop-ver">Ver</button><button type="button" class="btn xs" data-x="sop-otro">Reemplazar</button><button type="button" class="btn xs fant peligro" data-x="sop-quitar" aria-label="Quitar soporte">${ico('x')}</button><input type="file" id="sop-file" accept="image/*,application/pdf" hidden></div>`;
  if (ing) return `<label class="ct-sopin">${ico('clip')}<span><b>PDF de la factura o cuenta de cobro (opcional)</b><small>Queda en Drive, en 02 Contabilidad / Ingresos</small></span><input type="file" id="sop-file" accept="image/*,application/pdf"></label>`;
  return `<label class="ct-sopin">${ico('cam')}<span><b>Foto o PDF del soporte</b><small>Tome la foto de la factura o el recibo, o elija el PDF</small></span><input type="file" id="sop-file" accept="image/*,application/pdf"></label>
    <label class="chk ct-sin"><input type="checkbox" id="sop-sin"${d.sinSoporte ? ' checked' : ''}><span>Registrar sin soporte</span></label>
    <div id="sop-motf" class="${d.sinSoporte ? '' : 'hide'}"><input class="inp" id="sop-mot" value="${esc(d.motivoSin || '')}" placeholder="Motivo (ej.: compra informal, recibo perdido)" aria-label="Motivo"></div>`;
}
/* sube el soporte sin bloquear la pantalla; avisa si se intenta cerrar la página mientras sube */
let SUBIENDO = 0;
window.addEventListener('beforeunload', (e) => { if (SUBIENDO) { e.preventDefault(); e.returnValue = ''; } });
async function soporteDeFondo(id, f) {
  SUBIENDO++;
  try {
    const s = await subirSoporte(id, f), d = K.docs.find((x) => x.id === id);
    if (d) Object.assign(d, { soporte: s.soporte, ver: s.ver, sinSoporte: false });
    pintar(); HR.toast(`Soporte de <b>${esc(id)}</b> guardado en Drive.`, 'ok');
  } catch (err) { HR.toast(`Se guardó <b>${esc(id)}</b>, pero el soporte no subió: ${esc(err.message)}. Ábralo y cárguelo de nuevo.`, 'err', 9000); }
  finally { SUBIENDO--; }
}
async function subirSoporte(id, f) {
  let b64;
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
    if (f.size > 10 * 1024 * 1024) throw new Error('El PDF pesa más de 10 MB.');
    b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('No se pudo leer el PDF.')); r.readAsDataURL(f); });
  } else b64 = await U.comprimir(f, 2000, 0.85);
  return HR.apiOk('contSoporte', { id, b64 }, { timeout: 120000 });
}
async function verSoporte(id) {
  const pr = HR.progreso('Trayendo el soporte desde Drive…'); pr.set(0.5);
  try {
    const r = await HR.apiOk('contSoporteLeer', { id });
    if (/^data:application\/pdf/.test(r.url)) { const b = await (await fetch(r.url)).blob(); window.open(URL.createObjectURL(b), '_blank', 'noopener'); return; }
    const md = abrirModal(`<div class="mh"><h3>${esc(r.nombre)}</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div><div class="mb ct-verimg"><img src="${r.url}" alt="Soporte"></div>
      <div class="mf"><a class="btn" href="${esc(r.drive)}" target="_blank" rel="noopener">${ico('drive')}Abrir en Drive</a><button class="btn pri" data-x="volver">Volver</button></div>`, true);
    md.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (!b) return; const d = K.docs.find((x) => x.id === id) || K.movs.find((x) => x.id === id); if (d && d.clase) abrirDoc(d); else if (d) abrirMov(d); else cerrarModal(); });
  } catch (err) { HR.toast(esc(err.message), 'err'); } finally { pr.fin(); }
}
/* ---------- pagar todo o abonar una parte (1.13.8) */
const abonoChips = (s, ing) => `<div class="campo w4 ct-abc"><div class="chips seg ct-ab"><button type="button" class="chip on" data-ab="todo">${ing ? 'Recibir' : 'Pagar'} todo · ${pesos(s)}</button><button type="button" class="chip" data-ab="parte">Abonar una parte</button></div><small class="mut" id="ab-h"></small></div>`;
function abonoEnlazar(md, s, ing) {
  const inp = md.querySelector('[data-v]'), h = md.querySelector('#ab-h');
  const ver = () => { const v = num(inp.value), q = r2(s - v);
    h.innerHTML = !(v > 0) ? 'Escriba cuánto se ' + (ing ? 'recibió.' : 'abona.') : v > s + 1 ? `<b class="neg">Supera lo que falta (${pesos(s)}).</b>` : q > 0.5 ? `Abono de ${pesos(v)}: quedan <b>${pesos(q)}</b> ${ing ? 'por cobrar' : 'por pagar'}.` : 'Queda ' + (ing ? 'cobrado' : 'pagado') + ' completo.';
    md.querySelectorAll('[data-ab]').forEach((x) => x.classList.toggle('on', (x.dataset.ab === 'todo') === (Math.abs(v - s) <= 0.5))); };
  md.addEventListener('click', (e) => { const b = e.target.closest('[data-ab]'); if (!b) return; if (b.dataset.ab === 'todo') inp.value = milesC(s); else { inp.value = ''; inp.focus(); } ver(); });
  inp.addEventListener('input', ver); inp.addEventListener('change', () => { const v = num(inp.value); inp.value = v ? milesC(v) : ''; ver(); }); ver();
}
/* abonar (o devolver todo) a un socio lo que puso para un gasto; el abono se aplica a ese gasto */
function abonarSocio(id) {
  const d = K.docs.find((x) => x.id === id); if (!d) return;
  const so = socioDe(d), s = debeSocio(d), emp = K.cuentas.filter(deEmpresa);
  const md = abrirModal(`<div class="mh"><h3>Abonar al socio · ${esc(d.id)}</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb"><p class="ct-pagt"><b>Préstamo de ${esc(nomSocio(so))}</b><span>${esc(d.tercero)} · ${esc(d.concepto || d.categoria)} · se le debe ${pesos(s)}</span></p>
      ${emp.length ? `${abonoChips(s, false)}
      <div class="frm"><label class="campo w2"><span>Valor</span><input data-v inputmode="decimal" value="${milesC(s)}"></label><label class="campo w2"><span>Fecha</span><input type="date" data-f value="${hoy()}"></label>
        <label class="campo w4"><span>Sale de (caja o cuenta de la empresa)</span><select data-c>${optCuentas(cuentaEmpresa(), deEmpresa)}</select></label></div>
      <p class="mut" style="margin-top:4px">Queda como devolución a ${esc(nomSocio(so))} (Cuentas y movimientos) y se descuenta de lo que se le debe por este gasto.</p>`
      : `<div class="ct-aviso">${ico('conta')}<div><b>Primero cree la caja menor o la cuenta de la empresa</b><span>El abono al socio sale del dinero de la empresa. Cree la caja menor (o la cuenta bancaria), registre allí la plata que entre, y vuelva a «Abonar al socio».</span></div>
        <span class="ct-aviso-b"><button class="btn sm" data-x="caja">${ico('mas')}Crear caja menor</button><button class="btn sm" data-x="banco">${ico('mas')}Crear cuenta bancaria</button></span></div>`}</div>
    <div class="mf"><button class="btn" data-x="cerrar">${emp.length ? 'Cancelar' : 'Cerrar'}</button>${emp.length ? '<button class="btn pri" data-x="ok">Registrar abono</button>' : ''}</div>`);
  if (emp.length) abonoEnlazar(md, s, false);
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'cerrar') return cerrarModal();
    if (x === 'caja' || x === 'banco') return abrirCuenta(x === 'caja' ? { tipo: 'CAJA', nombre: 'Caja menor' } : { tipo: 'BANCO', nombre: 'Banco de la empresa' });
    if (x !== 'ok') return;
    const v = num(md.querySelector('[data-v]').value);
    if (!(v > 0)) return HR.toast('Escriba el valor del abono.', 'err');
    if (v > s + 1) return HR.toast(`El abono supera lo que se le debe por este gasto (${pesos(s)}).`, 'err');
    b.disabled = true;
    try {
      const r = await HR.apiOk('contMov', { mov: { tipo: 'REEMBOLSO', fecha: md.querySelector('[data-f]').value || hoy(), cuenta: md.querySelector('[data-c]').value, destino: so.id, valor: v,
        concepto: (v >= s - 0.5 ? 'Devolución del préstamo · ' : 'Abono al préstamo · ') + d.id + ' ' + d.tercero, docRef: d.id } });
      K.movs.push(r.mov); cerrarModal(); pintar();
      const q = debeSocio(d);
      HR.toast(q > 0.5 ? `Abono de ${pesos(v)} a ${esc(nomSocio(so))}. Por <b>${esc(d.id)}</b> se le deben ${pesos(q)}.` : `Se le devolvió todo a ${esc(nomSocio(so))} por <b>${esc(d.id)}</b>.`, 'ok');
    } catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; }
  });
}
function pagar(id) {
  const d = K.docs.find((x) => x.id === id); if (!d) return;
  const ing = d.clase === 'INGRESO', s = saldo(d);
  const md = abrirModal(`<div class="mh"><h3>${ing ? 'Pago recibido' : 'Pagar o abonar'} · ${esc(d.id)}</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb"><p class="ct-pagt"><b>${esc(d.tercero)}</b><span>${esc(d.concepto || d.categoria)} · ${ing ? 'por cobrar' : 'por pagar'} ${pesos(s)}</span></p>
      ${abonoChips(s, ing)}
      <div class="frm"><label class="campo w2"><span>Valor</span><input data-v inputmode="decimal" value="${milesC(s)}"></label><label class="campo w2"><span>Fecha</span><input type="date" data-f value="${hoy()}"></label>
      <label class="campo w2"><span>${ing ? 'Cuenta donde entró' : 'Pagado desde'}</span><select data-c>${ing ? optCuentas(cuentaDefecto(false)) : optCuentasG(cuentaDefecto(false))}</select></label><label class="campo w2"><span>Referencia (opcional)</span><input data-r placeholder="Ej.: transferencia, comprobante"></label>
      ${ing ? '' : debCampo(false)}</div></div>
    <div class="mf"><button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="ok">Registrar</button></div>`);
  if (!ing) debEnlazar(md, '[data-c]');
  abonoEnlazar(md, s, ing);
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cerrar') return cerrarModal();
    const v = num(md.querySelector('[data-v]').value);
    if (!(v > 0)) return HR.toast('Escriba el valor.', 'err');
    if (v > s + 1) return HR.toast(`El valor supera lo que falta (${pesos(s)}).`, 'err');
    b.disabled = true;
    try {
      const r = await HR.apiOk('contPago', { id, pago: { valor: num(md.querySelector('[data-v]').value), fecha: md.querySelector('[data-f]').value, cuenta: md.querySelector('[data-c]').value, ref: md.querySelector('[data-r]').value, aporte: debLeer(md) } });
      reemplazar(K.docs, r.doc); cerrarModal(); pintar();
      HR.toast(estado(r.doc) === 'PAGADO' ? `<b>${esc(id)}</b> quedó pagado.` : `Abono registrado. Saldo ${pesos(saldo(r.doc))}.`, 'ok');
    } catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; }
  });
}
/* ---------- pagos que salieron del bolsillo de un socio: ¿se le debe o es un aporte? (1.13.6) */
const optCuentasG = (sel) => {
  const g = (l, f) => { const o = optCuentas(sel, f); return o ? `<optgroup label="${esc(l)}">${o}</optgroup>` : ''; };
  return g('Bolsillos de los socios', (c) => c.tipo === 'SOCIO') + g('Cuentas de la empresa', (c) => c.tipo !== 'SOCIO');
};
const debCampo = (aporte) => `<div class="campo w4 ct-debc"><span>¿Se le debe devolver al socio?</span><div class="chips seg ct-deb"><button type="button" class="chip${aporte ? '' : ' on'}" data-deb="si">Sí, es un préstamo</button><button type="button" class="chip${aporte ? ' on' : ''}" data-deb="no">No, es un aporte</button></div><small class="mut">Préstamo: queda por pagar al socio y se le devuelve con las utilidades. Aporte: el gasto queda pagado y no se le devuelve.</small></div>`;
const debLeer = (md) => { const c = md.querySelector('.ct-debc'); return !!(c && !c.classList.contains('hide') && c.querySelector('[data-deb="no"].on')); };
function debEnlazar(md, sel) {
  const ver = () => { const c = cuenta(md.querySelector(sel).value), w = md.querySelector('.ct-debc'); if (w) w.classList.toggle('hide', !c || c.tipo !== 'SOCIO'); };
  md.querySelector(sel).addEventListener('change', ver); ver();
  md.addEventListener('click', (e) => { const b = e.target.closest('[data-deb]'); if (!b) return; md.querySelectorAll('[data-deb]').forEach((x) => x.classList.toggle('on', x === b)); });
}
function editarPago(d0, p) {
  const d = K.docs.find((x) => x.id === d0.id) || d0, ing = d.clase === 'INGRESO';
  const md = abrirModal(`<div class="mh"><h3>Editar pago · ${esc(d.id)}</h3><button class="btn xs fant" data-x="volver" aria-label="Volver">${ico('x')}</button></div>
    <div class="mb"><p class="ct-pagt"><b>${esc(d.tercero)}</b><span>${esc(d.concepto || d.categoria)} · neto ${pesos(d.neto)}</span></p>
      <div class="frm"><label class="campo w4"><span>${ing ? 'Cuenta donde entró' : '¿De dónde salió la plata?'}</span><select data-c>${ing ? optCuentas(p.cuenta) : optCuentasG(p.cuenta)}</select></label>
      ${ing ? '' : debCampo(!!p.aporte)}
      <label class="campo w2"><span>Valor</span><input data-v inputmode="decimal" value="${esc(milesC(p.valor))}"></label><label class="campo w2"><span>Fecha</span><input type="date" data-f value="${esc(p.fecha)}"></label>
      <label class="campo w4"><span>Referencia (opcional)</span><input data-r value="${esc(p.ref || '')}" placeholder="Ej.: transferencia, comprobante"></label></div>
      <p class="mut" style="margin-top:4px">Si el gasto todavía no se ha pagado (queda por pagar al proveedor), vuelva y quite el pago con la ✕.</p></div>
    <div class="mf"><button class="btn" data-x="volver">Cancelar</button><button class="btn pri" data-x="ok">Guardar el pago</button></div>`);
  if (!ing) debEnlazar(md, '[data-c]');
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'volver') return abrirDoc(d);
    const v = num(md.querySelector('[data-v]').value);
    if (!(v > 0)) return HR.toast('Escriba el valor del pago.', 'err');
    b.disabled = true;
    try {
      const r = await HR.apiOk('contPagoEditar', { id: d.id, pagoId: p.id, pago: { cuenta: md.querySelector('[data-c]').value, valor: v, fecha: md.querySelector('[data-f]').value, ref: md.querySelector('[data-r]').value, aporte: debLeer(md) } });
      reemplazar(K.docs, r.doc); pintar(); abrirDoc(r.doc);
      HR.toast(`Pago de <b>${esc(d.id)}</b> actualizado: ${esc(pagoTxt(r.doc.pagos.find((y) => y.id === p.id) || {}))}.`, 'ok');
    } catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; }
  });
}
async function eliminar(d) {
  if (!(await confirmar('Eliminar ' + d.id, 'Se borra el registro' + (d.soporte ? ' y su soporte va a la papelera de Drive' : '') + '. Si fue un documento real que ya no vale, mejor márquelo como anulado.', 'Eliminar', true))) { if (d.clase) abrirDoc(d); else abrirMov(d); return; }
  try { await HR.apiOk('contEliminar', { id: d.id }); K.docs = K.docs.filter((x) => x.id !== d.id); K.movs = K.movs.filter((x) => x.id !== d.id); pintar(); HR.toast(`<b>${esc(d.id)}</b> eliminado.`, 'ok'); }
  catch (err) { HR.toast(esc(err.message), 'err'); }
}

function abrirMov(m0) {
  const m = JSON.parse(JSON.stringify(m0)), nuevo = !m.id;
  if (!K.cuentas.length) { asegurarCuentas().then(() => abrirMov(m0)).catch((err) => HR.toast(esc(err.message), 'err')); return; }
  const md = abrirModal(`<div class="mh"><h3>${nuevo ? 'Nuevo movimiento' : esc(m.id)}</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb ct-form"><div class="ct-tipos" id="mv-tipos">${Object.entries(MV).map(([k, [l]]) => `<button type="button" class="chip${m.tipo === k ? ' on' : ''}" data-t="${k}">${esc(l)}</button>`).join('')}</div>
      <p class="mut ct-mvh" id="mv-h"></p>
      <div class="frm"><label class="campo"><span>Fecha</span><input type="date" data-k="fecha" value="${esc(m.fecha)}"></label>${money('valor', m.valor, 'Valor')}
        <label class="campo w2" id="mv-cu"><span id="mv-cul">Cuenta</span><select data-k="cuenta">${optCuentas(m.cuenta)}</select></label>
        <label class="campo w2" id="mv-de"><span>Hacia la cuenta</span><select data-k="destino"><option value="">—</option>${optCuentas(m.destino)}</select></label>
        <label class="campo w2"><span id="mv-tl">Tercero</span><input data-k="tercero" value="${esc(m.tercero || '')}"></label>
        <label class="campo w4"><span>Concepto</span><input data-k="concepto" value="${esc(m.concepto || '')}"></label>
        <label class="campo w4"><span>Notas</span><textarea data-k="nota" rows="2">${esc(m.nota || '')}</textarea></label></div>
      <div class="ct-sopz" id="sop-z">${sopZona(Object.assign({}, m, { sinSoporte: true }))}</div></div>
    <div class="mf">${nuevo ? '' : `<button class="btn peligro ct-del" data-x="eliminar" aria-label="Eliminar">${ico('basura')}<span class="tx">Eliminar</span></button><span style="flex:1"></span>`}<button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="guardar">Guardar</button></div>`);
  md.classList.add('ct-md');
  const sz = md.querySelector('#sop-z'); const sinBox = sz.querySelector('.ct-sin'); if (sinBox) sinBox.remove(); const mf = sz.querySelector('#sop-motf'); if (mf) mf.remove();
  const AYUDA = { APORTE: 'Dinero que los socios meten a la empresa (capital o aportes adicionales).', PRESTAMO: 'Plata que entra prestada (banco o un socio); queda como deuda.',
    ABONO_PRESTAMO: 'Pago a capital de un préstamo. Los intereses regístrelos como gasto «Intereses de préstamos».', TRANSFERENCIA: 'Mover plata entre cuentas de la empresa (por ejemplo, del banco a la caja).',
    REEMBOLSO: 'Devolverle a un socio lo que pagó de su bolsillo por la empresa.', RETIRO: 'Plata que sale para los socios (utilidades o retiros).',
    INGRESO_OTRO: 'Entradas que no son facturas: rendimientos, devoluciones, reintegros.', EGRESO_OTRO: 'Salidas que no son gastos con soporte (úselo poco).' };
  const pint = () => {
    md.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === m.tipo));
    const doble = m.tipo === 'TRANSFERENCIA' || m.tipo === 'REEMBOLSO';
    md.querySelector('#mv-de').classList.toggle('hide', !doble);
    md.querySelector('#mv-cul').textContent = doble ? 'Desde la cuenta' : (MV[m.tipo] || [0, 1])[1] > 0 ? 'Entra a la cuenta' : 'Sale de la cuenta';
    md.querySelector('#mv-tl').textContent = m.tipo === 'PRESTAMO' || m.tipo === 'ABONO_PRESTAMO' ? 'Entidad o persona del préstamo' : m.tipo === 'APORTE' || m.tipo === 'RETIRO' ? 'Socio' : 'Tercero (opcional)';
    md.querySelector('#mv-h').textContent = AYUDA[m.tipo] || 'Elija el tipo de movimiento.';
    if (m.tipo === 'REEMBOLSO') { const s = md.querySelector('[data-k="destino"]'); s.innerHTML = '<option value="">—</option>' + optCuentas(m.destino, (c) => c.tipo === 'SOCIO'); }
    else if (m.tipo === 'TRANSFERENCIA') { const s = md.querySelector('[data-k="destino"]'); s.innerHTML = '<option value="">—</option>' + optCuentas(m.destino); }
  };
  pint();
  const st = { archivo: null };
  md.addEventListener('change', (e) => {
    if (e.target.matches('[data-m]')) { const v = num(e.target.value); e.target.value = v ? miles(v) : ''; }
    if (e.target.id === 'sop-file') { const f = e.target.files[0]; if (f) { st.archivo = f; sz.innerHTML = sopZona(m, f); } }
    if (e.target.matches('[data-k="destino"]')) m.destino = e.target.value;
  });
  md.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]'); if (t) { m.tipo = t.dataset.t; pint(); return; }
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'cerrar') return cerrarModal();
    if (x === 'sop-ver') return verSoporte(m.id);
    if (x === 'sop-otro') { md.querySelector('#sop-file').click(); return; }
    if (x === 'sop-quitar') { try { const r = await HR.apiOk('contSoporteQuitar', { id: m.id }); const o = K.movs.find((y) => y.id === m.id); o.soporte = null; o.ver = r.ver; abrirMov(o); } catch (err) { HR.toast(esc(err.message), 'err'); } return; }
    if (x === 'eliminar') return eliminar(m);
    if (x === 'guardar') {
      md.querySelectorAll('[data-k]').forEach((i) => { m[i.dataset.k] = i.value; }); m.valor = num(md.querySelector('[data-m="valor"]').value);
      if (!m.tipo) return HR.toast('Elija el tipo de movimiento.', 'err');
      b.disabled = true; const pr = HR.progreso('Guardando…'); pr.set(0.4);
      try {
        const r = await HR.apiOk('contMov', { mov: m }); let mv = r.mov;
        if (st.archivo) { try { const s = await subirSoporte(mv.id, st.archivo); mv = Object.assign({}, mv, { soporte: s.soporte, ver: s.ver }); } catch (err) { HR.toast('El movimiento se guardó, pero el soporte no subió: ' + esc(err.message), 'err', 8000); } }
        reemplazar(K.movs, mv); cerrarModal(); pintar(); HR.toast(`<b>${esc(mv.id)}</b> guardado.`, 'ok');
      } catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; } finally { pr.fin(); }
    }
  });
}

function abrirCuenta(c0) {
  const c = Object.assign({ nombre: '', tipo: 'BANCO', ref: '', socio: '', saldoIni: 0, fechaIni: hoy(), activa: true, nota: '' }, c0 || {}), nuevo = !c.id;
  const md = abrirModal(`<div class="mh"><h3>${nuevo ? 'Nueva cuenta' : esc(c.nombre)}</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb"><div class="frm"><label class="campo w2"><span>Nombre</span><input data-k="nombre" value="${esc(c.nombre)}" placeholder="Ej.: Bancolombia ahorros empresa"></label>
      <label class="campo w2"><span>Tipo</span><select data-k="tipo">${opt(CU_TIPOS, c.tipo)}</select></label>
      <label class="campo w2"><span>Referencia corta</span><input data-k="ref" value="${esc(c.ref)}" placeholder="Ej.: ahorros ···1234"></label>
      <label class="campo w2" id="cu-so"><span>Socio</span><input data-k="socio" value="${esc(c.socio)}" placeholder="Nombre del socio"></label>
      <label class="campo w2"><span>Saldo inicial</span><input data-k="saldoIni" inputmode="decimal" value="${c.saldoIni ? miles(c.saldoIni) : ''}" placeholder="$0"></label>
      <label class="campo w2"><span>Fecha del saldo inicial</span><input type="date" data-k="fechaIni" value="${esc(c.fechaIni)}"></label>
      <label class="campo w4"><span>Notas</span><input data-k="nota" value="${esc(c.nota)}"></label>
      ${nuevo ? '' : `<label class="chk w4"><input type="checkbox" data-k="activa"${c.activa !== false ? ' checked' : ''}><span>Cuenta activa</span></label>`}</div>
      <p class="mut">No escriba el número completo de la cuenta: basta una referencia corta.</p></div>
    <div class="mf">${nuevo ? '' : `<button class="btn peligro ct-del" data-x="eliminar" aria-label="Eliminar">${ico('basura')}<span class="tx">Eliminar</span></button><span style="flex:1"></span>`}<button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="guardar">Guardar</button></div>`);
  const tipo = () => md.querySelector('#cu-so').classList.toggle('hide', md.querySelector('[data-k="tipo"]').value !== 'SOCIO');
  tipo(); md.addEventListener('change', (e) => { if (e.target.matches('[data-k="tipo"]')) tipo(); });
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cerrar') return cerrarModal();
    if (b.dataset.x === 'eliminar') { try { await HR.apiOk('contCuentaEliminar', { id: c.id }); K.cuentas = K.cuentas.filter((x) => x.id !== c.id); if (K.cuenta === c.id) K.cuenta = ''; cerrarModal(); pintar(); HR.toast('Cuenta eliminada.', 'ok'); } catch (err) { HR.toast(esc(err.message), 'err'); } return; }
    md.querySelectorAll('[data-k]').forEach((i) => { c[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value; }); c.saldoIni = num(c.saldoIni);
    b.disabled = true;
    try { const r = await HR.apiOk('contCuenta', { cuenta: c }); reemplazar(K.cuentas, r.cuenta); cerrarModal(); pintar(); HR.toast(`Cuenta <b>${esc(r.cuenta.nombre)}</b> guardada.`, 'ok'); }
    catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; }
  });
}
async function cuentasBase() {
  const socios = (HR.C && HR.C.SOCIOS && HR.C.SOCIOS.length) ? HR.C.SOCIOS : ['Socio 1', 'Socio 2'];
  const md = abrirModal(`<div class="mh"><h3>Cuentas sugeridas</h3></div><div class="mb"><p class="mut" style="margin-bottom:12px">Se crean estas cuentas. Luego puede cambiarles el nombre o desactivarlas.</p>
    <div class="frm"><label class="campo w4"><span>Cuenta bancaria de la empresa</span><input data-n="BANCO" value="Banco de la empresa"></label>
    <label class="campo w4"><span>Caja menor</span><input data-n="CAJA" value="Caja menor"></label>
    ${socios.map((s, i) => `<label class="campo w2"><span>Socio ${i + 1}</span><input data-s="${i}" value="${esc(s)}"></label>`).join('')}</div></div>
    <div class="mf"><button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="ok">Crear cuentas</button></div>`);
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cerrar') return cerrarModal();
    b.disabled = true;
    const L = [{ nombre: md.querySelector('[data-n="BANCO"]').value, tipo: 'BANCO' }, { nombre: md.querySelector('[data-n="CAJA"]').value, tipo: 'CAJA' }]
      .concat($$('[data-s]', md).map((i) => ({ nombre: 'Bolsillo ' + i.value.trim(), tipo: 'SOCIO', socio: i.value.trim() }))).filter((x) => x.nombre.trim() && x.nombre.trim() !== 'Bolsillo' && !K.cuentas.some((c) => sinTilde(c.nombre) === sinTilde(x.nombre.trim())));
    try { for (const c of L) { const r = await HR.apiOk('contCuenta', { cuenta: Object.assign({ fechaIni: hoy() }, c) }); reemplazar(K.cuentas, r.cuenta); } cerrarModal(); pintar(); HR.toast(`${L.length} cuentas creadas.`, 'ok'); }
    catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; await cargar(); pintar(); }
  });
}

/* ============================================================ importar gastos e ingresos desde Excel
   1) Se descarga el formato (hoja de datos con listas desplegables, hoja «Listas» y hoja «Instrucciones»).
   2) Se carga el archivo diligenciado: se revisa fila por fila en la app (errores y posibles duplicados) y se importa
      todo en un solo envío; el servidor vuelve a validar y, si una fila falla, no guarda ninguna. */
const FORMAS = [['EMPRESA', 'Pagó la empresa'], ['SOCIO', 'Préstamo de un socio'], ['APORTE', 'Aporte de un socio (no se devuelve)'], ['CREDITO', 'Por pagar al proveedor']];
const leerForma = (t) => { const k = clave(String(t == null ? '' : t)); if (!k) return ''; if (/aporte/.test(k)) return 'APORTE'; if (/prestamo|socio|bolsillo/.test(k)) return 'SOCIO'; if (/empresa|caja|banco/.test(k)) return 'EMPRESA'; if (/pagar|pendiente|credito|proveedor/.test(k)) return 'CREDITO'; return null; };
const COLS = {
  GASTO: [['fecha', 'Fecha', 'fecha', 1], ['tercero', 'Proveedor', 'txt', 1], ['nit', 'NIT o cédula', 'txt'], ['categoria', 'Categoría', 'cat', 1], ['concepto', 'Concepto', 'txt'],
    ['numero', 'No. factura', 'txt'], ['tipoSoporte', 'Tipo de soporte', 'sop'], ['valor', 'Valor', 'num', 1], ['ivaModo', 'IVA', 'iva'], ['ivaValor', 'Valor del IVA', 'num'], ['otros', 'Otros impuestos', 'num'],
    ['r.fuente', 'Retención en la fuente', 'num'], ['r.iva', 'ReteIVA', 'num'], ['r.ica', 'ReteICA', 'num'], ['r.otras', 'Otras deducciones', 'num'],
    ['forma', 'Forma de pago', 'forma'], ['cuenta', 'Cuenta o bolsillo que pagó', 'cuenta'], ['fechaPago', 'Fecha de pago', 'fecha'], ['vence', 'Vence', 'fecha'], ['cotId', 'Cotización', 'cot'], ['motivoSin', 'Sin soporte (motivo)', 'txt'], ['nota', 'Notas', 'txt']],
  INGRESO: [['fecha', 'Fecha', 'fecha', 1], ['tercero', 'Cliente', 'txt', 1], ['nit', 'NIT o cédula', 'txt'], ['categoria', 'Categoría', 'cat', 1], ['concepto', 'Concepto', 'txt'],
    ['numero', 'No. factura o cuenta de cobro', 'txt'], ['valor', 'Valor', 'num', 1], ['ivaModo', 'IVA', 'iva'], ['ivaValor', 'Valor del IVA', 'num'],
    ['r.fuente', 'Retención en la fuente', 'num'], ['r.iva', 'ReteIVA', 'num'], ['r.ica', 'ReteICA', 'num'], ['r.estampillas', 'Estampillas', 'num'], ['r.otras', 'Otras deducciones', 'num'],
    ['cuenta', 'Recibido en (cuenta)', 'cuenta'], ['fechaPago', 'Fecha de pago', 'fecha'], ['vence', 'Vence', 'fecha'], ['cotId', 'Cotización', 'cot'], ['nota', 'Notas', 'txt']]
};
const AYUDA_COL = {
  fecha: 'Fecha del documento, dd/mm/aaaa.', tercero: 'Nombre como aparece en la factura.', nit: 'Opcional.', categoria: 'Una de la lista (hoja «Listas»).',
  concepto: 'Qué se compró o qué se cobró.', numero: 'Número de la factura o del documento.', tipoSoporte: 'Uno de la lista. Vacío = factura electrónica.',
  valor: 'El valor de la factura o lo que se pagó, en pesos y sin signos. Si ya trae el IVA, elija «Ya incluye IVA…» en la columna IVA.',
  ivaModo: 'Elija de la lista: No tiene IVA · Ya incluye IVA del 19 % (o 5 %) · Más IVA del 19 % (o 5 %), que se suma · Escribir el valor del IVA. Vacío = no tiene IVA.',
  ivaValor: 'Solo si en IVA eligió «Escribir el valor del IVA»: el IVA en pesos.', otros: 'Impoconsumo u otros impuestos.',
  'r.fuente': 'Retención en la fuente.', 'r.iva': 'ReteIVA.', 'r.ica': 'ReteICA.', 'r.estampillas': 'Estampillas que descuenta la entidad.', 'r.otras': 'Otros descuentos.',
  forma: 'Elija: «Pagó la empresa» (de una cuenta o caja de la empresa) · «Préstamo de un socio» (lo pagó un socio con su dinero; queda por devolverle) · «Aporte de un socio (no se devuelve)» · «Por pagar al proveedor».',
  cuenta: 'Pagó la empresa: la cuenta o caja. Préstamo o aporte de un socio: su bolsillo o el compartido (también sirve el nombre del socio). Por pagar: déjela vacía.', fechaPago: 'Vacío = la misma fecha del documento.', vence: 'Fecha de vencimiento, si queda pendiente.',
  cotId: 'Código de la cotización (COT-AAAA-NNN), si es de un trabajo.', motivoSin: 'Si no hay soporte, escriba el motivo. El soporte se carga después desde la app.', nota: 'Opcional.'
};
const libsImp = {};
const cargarLib = (src) => libsImp[src] || (libsImp[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete libsImp[src]; rej(new Error('No se pudo cargar ' + src)); }; document.head.appendChild(s); }));
const nombreClase = (cl) => (cl === 'INGRESO' ? 'Ingresos' : 'Gastos');
const nCol = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

async function descargarFormato(clase) {
  const pr = HR.progreso('Preparando el formato…'); pr.set(0.3);
  try {
    await Promise.all([cargarXLSX(), cargarLib('lib/jszip-3.10.1.min.js')]);
    const X = window.XLSX, wb = X.utils.book_new(), C = COLS[clase], ing = clase === 'INGRESO';
    const cats = ing ? catsI() : catsG().map((c) => c[0]);
    const cuentas = K.cuentas.filter((c) => c.activa !== false).map((c) => c.nombre);
    const cots = ((HR.cotIndice ? HR.cotIndice() : []) || []).map((c) => c.id);
    const sops = Object.values(SOP);
    // hoja de datos: solo encabezados
    const ws = X.utils.aoa_to_sheet([C.map((c) => c[1] + (c[3] ? ' *' : ''))]);
    ws['!cols'] = C.map((c) => ({ wch: c[2] === 'txt' && /tercero|concepto|nota|motivoSin/.test(c[0]) ? 32 : c[2] === 'cat' || c[2] === 'cuenta' ? 30 : c[2] === 'fecha' ? 13 : 16 }));
    ws['!ref'] = 'A1:' + nCol(C.length - 1) + '501';
    X.utils.book_append_sheet(wb, ws, nombreClase(clase));
    // listas
    const ivas = ivaOpciones().map((o) => o[1]), formas = ing ? [] : FORMAS.map((f) => f[1]);
    const largo = Math.max(cats.length, cuentas.length, sops.length, cots.length, ivas.length, formas.length, 1);
    const L = [['Categorías', 'Cuentas y bolsillos', 'Tipos de soporte', 'Cotizaciones', 'IVA', 'Formas de pago']];
    for (let i = 0; i < largo; i++) L.push([cats[i] || '', cuentas[i] || '', ing ? '' : sops[i] || '', cots[i] || '', ivas[i] || '', formas[i] || '']);
    const wl = X.utils.aoa_to_sheet(L); wl['!cols'] = [{ wch: 44 }, { wch: 40 }, { wch: 40 }, { wch: 16 }, { wch: 32 }, { wch: 28 }];
    X.utils.book_append_sheet(wb, wl, 'Listas');
    // instrucciones con un ejemplo
    const ej = ing ? { fecha: '05/12/2026', tercero: 'Conjunto Residencial Ejemplo', nit: '900123456-7', categoria: 'Inspección CCTV', concepto: 'Inspección CCTV de 658 m de red', numero: 'FE-001', valor: 9343600, ivaModo: 'No tiene IVA', 'r.fuente': 373744, cuenta: cuentas[0] || '', fechaPago: '', vence: '04/01/2027' }
      : { fecha: '05/12/2026', tercero: 'Estación de servicio', categoria: 'Transporte y combustible', concepto: 'Gasolina para la inspección', valor: 120000, ivaModo: 'Ya incluye IVA del ' + tarifaG() + ' %', forma: 'Préstamo de un socio', cuenta: cuentas.find((c) => /bolsillo/i.test(c)) || cuentas[0] || '', fechaPago: '05/12/2026' };
    const I = [['Cómo diligenciar el formato de ' + nombreClase(clase).toLowerCase() + ' de HYDRO-ROV'], [],
      ['1. Escriba un registro por fila en la hoja «' + nombreClase(clase) + '», desde la fila 2. Las columnas con * son obligatorias.'],
      ['2. Categoría, cuenta, tipo de soporte y cotización tienen lista desplegable (vienen de la hoja «Listas»).'],
      ['3. ' + (ing ? 'Si escribe la cuenta, el registro queda pagado por el valor neto en esa fecha de pago. Si la deja vacía, queda por cobrar.' : 'Forma de pago: «Pagó la empresa» (escriba la cuenta o caja), «Préstamo de un socio» (escriba su bolsillo o el compartido: queda por devolverle con las utilidades), «Aporte de un socio (no se devuelve)» o «Por pagar al proveedor».')],
      ['4. Valores en pesos, sin el signo $. Fechas en formato dd/mm/aaaa.'],
      ['   IVA: en «Valor» escriba lo que dice la factura y en «IVA» diga cómo viene: si el valor ya trae el IVA, elija «Ya incluye IVA del 19 %»; si el IVA va aparte, «Más IVA del 19 %»; si no tiene, «No tiene IVA».'],
      ['5. Guarde el archivo y cárguelo en la app (Contabilidad → ' + nombreClase(clase) + ' → Importar desde Excel). La app le muestra cada fila antes de guardar.'],
      ['6. Las fotos o PDF de los soportes se cargan después, abriendo cada registro en la app.'], [],
      ['Columna', 'Qué escribir', 'Ejemplo'], ...C.map((c) => [c[1] + (c[3] ? ' *' : ''), AYUDA_COL[c[0]] || '', ej[c[0]] == null ? '' : ej[c[0]]])];
    const wi = X.utils.aoa_to_sheet(I); wi['!cols'] = [{ wch: 30 }, { wch: 80 }, { wch: 34 }];
    X.utils.book_append_sheet(wb, wi, 'Instrucciones');
    // listas desplegables: se agregan al XML de la hoja de datos
    const data = X.write(wb, { type: 'array', bookType: 'xlsx' });
    const zip = await window.JSZip.loadAsync(data), ruta = 'xl/worksheets/sheet1.xml';
    let xml = await zip.file(ruta).async('string');
    const fin = (n) => (n > 0 ? n + 1 : 2);
    const listas = { cat: `Listas!$A$2:$A$${fin(cats.length)}`, cuenta: `Listas!$B$2:$B$${fin(cuentas.length)}`, sop: `Listas!$C$2:$C$${fin(sops.length)}`, cot: `Listas!$D$2:$D$${fin(cots.length)}`, iva: `Listas!$E$2:$E$${fin(ivas.length)}`, forma: `Listas!$F$2:$F$${fin(formas.length)}` };
    const dv = C.map((c, i) => {
      const col = nCol(i), rg = `${col}2:${col}501`;
      if (listas[c[2]] && !(c[2] === 'sop' && ing)) return `<dataValidation type="list" allowBlank="1" showErrorMessage="${c[2] === 'cot' ? 0 : 1}" errorTitle="Valor no válido" error="Elija un valor de la lista." sqref="${rg}"><formula1>${listas[c[2]]}</formula1></dataValidation>`;
      if (c[2] === 'fecha') return `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Fecha no válida" error="Escriba la fecha como dd/mm/aaaa." sqref="${rg}"><formula1>36526</formula1></dataValidation>`;
      return '';
    }).filter(Boolean);
    const bloque = `<dataValidations count="${dv.length}">${dv.join('')}</dataValidations>`;
    const m = xml.match(/<\/sheetData>(\s*<autoFilter[^>]*\/>)?(\s*<mergeCells[\s\S]*?<\/mergeCells>)?/);
    xml = m ? xml.replace(m[0], m[0] + bloque) : xml.replace('</worksheet>', bloque + '</worksheet>');
    zip.file(ruta, xml);
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `HYDRO-ROV - Formato de ${nombreClase(clase).toLowerCase()}.xlsx`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  } catch (err) { HR.toast(esc(err.message), 'err'); } finally { pr.fin(); }
}

/* ---------- lectura del archivo diligenciado */
function fechaDe(v, X) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' && isFinite(v)) { const p = X.SSF.parse_date_code(v); return p ? `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}` : null; }
  if (v instanceof Date && !isNaN(v)) return iso(v);
  const t = String(v).trim();
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; const s = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return isNaN(D(s)) || Number(m[2]) > 12 ? null : s; }
  m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return null;
}
const clave = (s) => sinTilde(s).replace(/[*()]/g, '').replace(/\s+/g, ' ').trim();
/* «IVA» del Excel → [modo, %]. Acepta las opciones de la lista y formas cortas: «no», «incluido 19», «19%» (= se suma), «manual» */
function leerIva(t) {
  const k = clave(String(t == null ? '' : t)).replace(/%/g, ' ').replace(/\s+/g, ' ').trim();
  if (!k || /^(no|no tiene|no tiene iva|sin iva|exento|excluido|0)$/.test(k)) return ['NO', 0];
  const p = Number((k.match(/(\d+(?:[.,]\d+)?)/) || [])[1]?.replace(',', '.')) || tarifaG();
  if (/inclu/.test(k)) return ['INCL', p];
  if (/^mas|se suma|aparte|^\d+(?:[.,]\d+)?$/.test(k)) return ['MAS', p];
  if (/escrib|manual|valor del iva/.test(k)) return ['MANUAL', 0];
  return null;
}
async function leerArchivo(file, clase) {
  await cargarXLSX();
  const X = window.XLSX, wb = X.read(await file.arrayBuffer(), { type: 'array' });
  const hoja = wb.Sheets[nombreClase(clase)] || wb.Sheets[wb.SheetNames.find((n) => !/^(listas|instrucciones)$/i.test(n))];
  if (!hoja) throw new Error('El archivo no tiene una hoja de datos.');
  const filas = X.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: '' });
  const C = COLS[clase], hi = filas.findIndex((f) => f.some((c) => clave(c) === 'fecha'));
  if (hi < 0) throw new Error('No encontré la fila de encabezados (con la columna «Fecha»). Use el formato descargado.');
  const pos = {}; filas[hi].forEach((h, i) => { const k = clave(h); const c = C.find((x) => clave(x[1]) === k); if (c) pos[c[0]] = i; else if (k === 'valor antes de iva') pos.base = i; else if (k === 'pagado desde cuenta') pos.cuenta = i; else if (k === 'iva' && pos.ivaModo == null) pos.ivaModo = i; });
  if (pos.valor == null && pos.base != null) { pos.iva = pos.ivaModo; delete pos.ivaModo; }   // formato anterior
  const faltan = C.filter((c) => c[3] && pos[c[0]] == null && !(c[0] === 'valor' && pos.base != null)).map((c) => c[1]);
  if (faltan.length) throw new Error('Faltan columnas obligatorias: ' + faltan.join(', ') + '. Use el formato descargado.');
  const cats = (clase === 'INGRESO' ? catsI() : catsG().map((c) => c[0])), sopK = Object.entries(SOP);
  const out = [];
  filas.slice(hi + 1).forEach((f, j) => {
    const v = (k) => (pos[k] == null ? '' : f[pos[k]]);
    if (C.every((c) => String(v(c[0]) ?? '').trim() === '')) return;
    const fila = hi + j + 2, err = [];
    const d = { clase, ret: {}, deducible: true };
    const fe = fechaDe(v('fecha'), X); if (!fe) err.push('fecha no válida'); d.fecha = fe || '';
    d.tercero = String(v('tercero')).trim(); if (!d.tercero) err.push(clase === 'INGRESO' ? 'falta el cliente' : 'falta el proveedor');
    d.nit = String(v('nit')).trim(); d.concepto = String(v('concepto')).trim(); d.numero = String(v('numero')).trim(); d.nota = String(v('nota')).trim();
    const ct = String(v('categoria')).trim(), cm = cats.find((c) => clave(c) === clave(ct));
    if (!ct) err.push('falta la categoría'); else if (!cm) err.push(`categoría «${ct}» no está en la lista`); d.categoria = cm || ct;
    const n = (k) => { const x = v(k); if (typeof x === 'number') return x; const t = String(x).trim(); if (!t) return 0; if (/%$/.test(t)) return null; return num(t); };
    if (pos.valor != null) {
      const val = n('valor'); if (!(val > 0)) err.push('falta el valor');
      const im = leerIva(v('ivaModo'));
      if (!im) err.push(`IVA «${String(v('ivaModo')).trim()}» no es una opción de la lista`);
      const c = calcIva(val, im ? im[0] : 'NO', im ? im[1] : 0, n('ivaValor'));
      if (im && im[0] === 'MANUAL' && !(n('ivaValor') > 0)) err.push('eligió escribir el IVA pero falta «Valor del IVA»');
      d.base = c.base; d.iva = c.iva; d.ivaModo = im ? im[0] : 'NO'; d.ivaPct = im ? im[1] : 0;
    } else {   // formato anterior (columnas «Valor antes de IVA» e «IVA»)
      d.base = n('base'); if (!(d.base > 0)) err.push('falta el valor antes de IVA');
      const ivaT = String(v('iva')).trim(); d.iva = /%$/.test(ivaT) ? Math.round((d.base * num(ivaT)) / 100) : n('iva') || 0;
    }
    d.otros = n('otros') || 0;
    ['fuente', 'iva', 'ica', 'estampillas', 'otras'].forEach((k) => { d.ret[k] = n('r.' + k) || 0; });
    if ([d.base, d.iva, d.otros, ...Object.values(d.ret)].some((x) => x < 0)) err.push('hay valores negativos');
    d.total = r2(d.base + d.iva + d.otros); d.retTotal = r2(Object.values(d.ret).reduce((s, x) => s + x, 0)); d.neto = r2(d.total - d.retTotal);
    if (d.neto < 0) err.push('las retenciones superan el total');
    const ve = fechaDe(v('vence'), X); if (ve === null) err.push('vencimiento no válido'); d.vence = ve || '';
    if (d.vence && d.fecha && d.vence < d.fecha) err.push('vence antes de la fecha');
    const cot = String(v('cotId')).trim().toUpperCase(); if (cot && !/^COT-\d{4}-\d{3,4}$/.test(cot)) err.push(`cotización «${cot}» no válida`); d.cotId = /^COT-\d{4}-\d{3,4}$/.test(cot) ? cot : '';
    if (clase === 'GASTO') {
      const ts = clave(v('tipoSoporte')), sm = sopK.find(([k, l]) => clave(l) === ts || clave(k.replace(/_/g, ' ')) === ts);
      if (ts && !sm) err.push('tipo de soporte no está en la lista'); d.tipoSoporte = sm ? sm[0] : 'FACTURA_ELECTRONICA';
      d.motivoSin = String(v('motivoSin')).trim(); d.sinSoporte = !!d.motivoSin;
    }
    const cu = String(v('cuenta')).trim();
    let pago = null, fo = clase === 'GASTO' ? leerForma(v('forma')) : '';
    if (fo === null) { err.push(`forma de pago «${String(v('forma')).trim()}» no es de la lista`); fo = ''; }
    const buscarCu = (t, socio) => K.cuentas.find((x) => (socio ? x.tipo === 'SOCIO' : x.tipo !== 'SOCIO') && clave(x.nombre) === clave(t))
      || (socio ? K.cuentas.find((x) => x.tipo === 'SOCIO' && (clave(x.socio || '') === clave(t) || (esCompartido(x) && /compartid|los dos|ambos/.test(clave(t))))) : null);
    let c = null;
    if (fo === 'CREDITO') c = null;
    else if (fo === 'SOCIO' || fo === 'APORTE') { if (!cu) err.push('diga qué socio puso el dinero (su bolsillo o el compartido)'); else { c = buscarCu(cu, true); if (!c) err.push(`«${cu}» no es un bolsillo de socio`); } }
    else if (fo === 'EMPRESA') {
      const emp = K.cuentas.filter(deEmpresa);
      if (!emp.length) err.push('aún no hay cuenta ni caja de la empresa: use «Préstamo de un socio»');
      else if (!cu) { if (emp.length === 1) c = emp[0]; else err.push('diga desde qué cuenta de la empresa se pagó'); }
      else { c = buscarCu(cu, false); if (!c) err.push(`«${cu}» no es una cuenta de la empresa`); }
    } else if (cu) { c = buscarCu(cu, false) || buscarCu(cu, true); if (!c) err.push(`cuenta «${cu}» no existe`); }
    if (c) {
      const fp = fechaDe(v('fechaPago'), X); if (fp === null) err.push('fecha de pago no válida');
      const ap = fo === 'APORTE' && c.tipo === 'SOCIO';
      pago = { cuenta: c.id, fecha: fp || d.fecha, aporte: ap, nombre: c.tipo === 'SOCIO' ? (ap ? 'Aporte de ' : 'Préstamo de ') + nomSocio(c) : c.nombre, socio: c.tipo === 'SOCIO' && !ap };
    }
    const dup = !err.length && K.docs.some((x) => x.clase === clase && !x.anulado && x.fecha === d.fecha && clave(x.tercero) === clave(d.tercero) && Math.abs(x.total - d.total) < 1 && (x.numero || '') === d.numero);
    out.push({ fila, doc: d, pago, err, dup });
  });
  // repetidos dentro del mismo archivo
  out.forEach((r, i) => { if (!r.err.length && out.slice(0, i).some((o) => o.doc.fecha === r.doc.fecha && clave(o.doc.tercero) === clave(r.doc.tercero) && Math.abs(o.doc.total - r.doc.total) < 1 && o.doc.numero === r.doc.numero)) r.dup = true; });
  return out;
}

function elegirImportar() {
  const md = abrirModal(`<div class="mh"><h3>Importar desde Excel</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb"><p class="ayuda-c" style="margin:0 0 14px">Descargue el formato, llénelo con todos los registros y cárguelo: la app revisa cada fila antes de guardar.</p>
      <div class="ct-imp-el"><button type="button" class="ct-imp-op" data-cl="GASTO">${ico('subir')}<b>Gastos</b><span>Compras, servicios, viáticos, nómina…</span></button>
      <button type="button" class="ct-imp-op" data-cl="INGRESO">${ico('subir')}<b>Ingresos</b><span>Facturas o cuentas de cobro emitidas</span></button></div></div>`);
  md.addEventListener('click', (e) => { const o = e.target.closest('[data-cl]'); if (o) { cerrarModal(); importar(o.dataset.cl); return; } if (e.target.closest('[data-x="cerrar"]')) cerrarModal(); });
}
function importar(clase) {
  const ing = clase === 'INGRESO', st = { filas: null, dups: false };
  const md = abrirModal(`<div class="mh"><h3>Importar ${nombreClase(clase).toLowerCase()} desde Excel</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb ct-imp-b">
      <div class="ct-paso"><b>1</b><div><h4>Descargue el formato</h4><p>Trae las columnas, listas desplegables con sus categorías, cuentas${ing ? '' : ', tipos de soporte'} y cotizaciones, e instrucciones con un ejemplo.</p>
        <button type="button" class="btn sm" data-x="formato">${ico('descarga')}Descargar formato de ${nombreClase(clase).toLowerCase()}</button></div></div>
      <div class="ct-paso"><b>2</b><div><h4>Cargue el archivo diligenciado</h4><p>La app revisa cada fila antes de guardar. Si una fila tiene un error, no se importa nada hasta corregirla.</p>
        <label class="btn sm pri ct-file">${ico('subir')}Elegir archivo Excel<input type="file" id="imp-f" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label></div></div>
      <div id="imp-prev"></div></div>
    <div class="mf"><button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="importar" disabled>Importar</button></div>`);
  md.classList.add('ct-md');
  const boton = md.querySelector('[data-x="importar"]');
  const pintarPrev = () => {
    const F = st.filas, malas = F.filter((r) => r.err.length), dups = F.filter((r) => r.dup && !r.err.length);
    const van = F.filter((r) => !r.err.length && (!r.dup || st.dups));
    const tot = van.reduce((s, r) => s + r.doc.total, 0);
    md.querySelector('#imp-prev').innerHTML = `<div class="ct-imp-res"><span class="ok">${F.length - malas.length - dups.length} listas</span>${malas.length ? `<span class="rojo">${malas.length} con errores</span>` : ''}${dups.length ? `<span class="am">${dups.length} posible${dups.length === 1 ? '' : 's'} duplicado${dups.length === 1 ? '' : 's'}</span>` : ''}<span>Total ${pesos(tot)}</span></div>
      ${dups.length ? `<label class="chk"><input type="checkbox" id="imp-dups"${st.dups ? ' checked' : ''}><span>Importar también los posibles duplicados (ya hay un registro con la misma fecha, ${ing ? 'cliente' : 'proveedor'}, valor y número)</span></label>` : ''}
      <div class="tw ct-imp-t"><table class="tabla resp"><thead><tr><th>Fila</th><th>Fecha</th><th>${ing ? 'Cliente' : 'Proveedor'} y concepto</th><th class="r">Total</th><th>${ing ? 'Recibido en' : 'Cómo se pagó'}</th><th>Revisión</th></tr></thead><tbody>
      ${F.slice(0, 200).map((r) => `<tr class="${r.err.length ? 'mal' : r.dup ? 'dup' : ''}"><td class="mono c-fila" data-l="Fila">${r.fila}</td><td class="c-fe">${esc(r.doc.fecha ? fC(r.doc.fecha) : '—')}</td><td class="c-cli"><b>${esc(r.doc.tercero || '—')}</b><small>${esc([r.doc.categoria, r.doc.concepto].filter(Boolean).join(' · '))}</small></td>
        <td class="r mono c-tot">${pesos(r.doc.total)}</td><td class="c-cta">${r.pago ? esc(r.pago.nombre) + (r.pago.socio ? '<small>queda por devolverle</small>' : '') : `<span class="mut">${ing ? 'por cobrar' : 'por pagar al proveedor'}</span>`}</td>
        <td class="c-rev">${r.err.length ? `<span class="rojo">${esc(r.err.join('; '))}</span>` : r.dup ? '<span class="am">posible duplicado</span>' : '<span class="ok">bien</span>'}</td></tr>`).join('')}</tbody></table></div>
      ${F.length > 200 ? `<p class="mut">Se muestran 200 de ${F.length} filas.</p>` : ''}`;
    const cb = md.querySelector('#imp-dups'); if (cb) cb.addEventListener('change', () => { st.dups = cb.checked; pintarPrev(); });
    boton.disabled = !!malas.length || !van.length;
    boton.textContent = malas.length ? 'Corrija los errores' : `Importar ${van.length}`;
  };
  md.addEventListener('change', async (e) => {
    if (e.target.id !== 'imp-f' || !e.target.files[0]) return;
    const pr = HR.progreso('Leyendo el archivo…'); pr.set(0.4);
    try { await asegurarCuentas(); st.filas = await leerArchivo(e.target.files[0], clase); if (!st.filas.length) throw new Error('El archivo no tiene filas con datos.'); pintarPrev(); }
    catch (err) { md.querySelector('#imp-prev').innerHTML = `<p class="rojo ct-imp-err">${esc(err.message)}</p>`; boton.disabled = true; }
    finally { pr.fin(); e.target.value = ''; }
  });
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cerrar') return cerrarModal();
    if (b.dataset.x === 'formato') { await asegurarCuentas().catch(() => {}); return descargarFormato(clase); }
    if (b.dataset.x !== 'importar' || !st.filas) return;
    const van = st.filas.filter((r) => !r.err.length && (!r.dup || st.dups));
    b.disabled = true; const pr = HR.progreso(`Importando ${van.length} registros…`); pr.set(0.5);
    try {
      const r = await HR.api('contImportar', { clase, filas: van.map((x) => ({ fila: x.fila, doc: x.doc, pago: x.pago ? { cuenta: x.pago.cuenta, fecha: x.pago.fecha, aporte: !!x.pago.aporte } : null })) }, { timeout: 180000 });
      if (!r.ok) {
        if (r.errores) { r.errores.forEach((x) => { const f = st.filas.find((y) => y.fila === x.fila); if (f) f.err.push(x.error); }); pintarPrev(); }
        throw new Error(r.error || 'No se pudo importar.');
      }
      r.docs.forEach((d) => reemplazar(K.docs, d)); cerrarModal(); K.tab = ing ? 'ingresos' : 'gastos'; pintar();
      HR.toast(`Se importaron <b>${r.docs.length}</b> ${ing ? 'ingresos' : 'gastos'} (${esc(r.docs[0].id)} a ${esc(r.docs[r.docs.length - 1].id)})${r.avisados ? ' · se avisó al otro creador' : ''}.`, 'ok', 7000);
    } catch (err) { HR.toast(esc(err.message), 'err'); b.disabled = false; } finally { pr.fin(); }
  });
}

/* ============================================================ exportar a Excel para el contador */
let xlsxListo = null;
function cargarXLSX() {
  if (window.XLSX) return Promise.resolve();
  if (!xlsxListo) xlsxListo = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/xlsx-0.20.3.min.js'; s.onload = res; s.onerror = () => { xlsxListo = null; rej(new Error('No se pudo cargar la librería de Excel.')); }; document.head.appendChild(s); });
  return xlsxListo;
}
async function exportar() {
  const md = abrirModal(`<div class="mh"><h3>Exportar para el contador</h3><button class="btn xs fant" data-x="cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="mb"><p class="mut" style="margin-bottom:12px">Un Excel con hojas de resumen, ingresos, gastos (con enlace a cada soporte en Drive), recaudos y pagos, movimientos, saldos de cuentas, cartera y cuentas por pagar. Queda descargado y una copia en Drive, carpeta «Contabilidad / Exportes para el contador».</p>
      <div class="frm"><label class="campo w2"><span>Desde</span><input type="date" id="ex-a" value="${rango()[0] === '0000-01-01' ? primeraFecha() : rango()[0]}"></label><label class="campo w2"><span>Hasta</span><input type="date" id="ex-b" value="${rango()[1] === '9999-12-31' ? hoy() : rango()[1]}"></label></div></div>
    <div class="mf"><button class="btn" data-x="cerrar">Cancelar</button><button class="btn pri" data-x="ok">${ico('descarga')}Exportar</button></div>`);
  md.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cerrar') return cerrarModal();
    const a = md.querySelector('#ex-a').value, z = md.querySelector('#ex-b').value;
    if (!a || !z || z < a) return HR.toast('Revise las fechas.', 'err');
    cerrarModal();
    const pr = HR.progreso('Armando el Excel…'); pr.set(0.2);
    try {
      await cargarXLSX(); pr.set(0.5);
      const { b64, nombre, wb } = libro(a, z);
      window.XLSX.writeFile(wb, nombre);
      pr.set(0.75, 'Guardando la copia en Drive…');
      const r = await HR.apiOk('contExport', { b64, nombre }, { timeout: 120000 });
      HR.toast(`Excel descargado. Copia en Drive: <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.nombre)}</a>`, 'ok', 9000);
    } catch (err) { HR.toast(esc(err.message), 'err'); } finally { pr.fin(); }
  });
}
function libro(a, z) {
  const X = window.XLSX, wb = X.utils.book_new(), en = (f) => f >= a && f <= z, R = resultados(a, z), emp = K.cfg.empresa || 'HYDRO-ROV S.A.S.';
  const hoja = (nombre, cab, filas, anchos, monedas = [], links = {}) => {
    const fe = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T12:00:00') : v);
    const ws = X.utils.aoa_to_sheet([cab, ...filas.map((f) => f.map(fe))], { cellDates: true });
    Object.keys(ws).forEach((k) => { if (k[0] !== '!' && ws[k].t === 'd') ws[k].z = 'dd/mm/yyyy'; });
    ws['!cols'] = anchos.map((w) => ({ wch: w })); ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: filas.length, c: cab.length - 1 } }) };
    for (let r = 1; r <= filas.length; r++) {
      monedas.forEach((c) => { const cell = ws[X.utils.encode_cell({ r, c })]; if (cell && cell.t === 'n') cell.z = '#,##0'; });
      Object.entries(links).forEach(([c, f]) => { const url = f(r - 1), cell = ws[X.utils.encode_cell({ r, c: Number(c) })]; if (url && cell) cell.l = { Target: url, Tooltip: 'Abrir soporte' }; });
    }
    X.utils.book_append_sheet(wb, ws, nombre);
  };
  const ests = (d) => EST[estado(d)];
  // resumen
  const P = posicion(z);
  const res = [[emp + (K.cfg.nit ? ' · NIT ' + K.cfg.nit : '')], ['Informe de gestión del ' + a + ' al ' + z + ' — generado el ' + hoy() + ' desde analisis.hydro-rov.com'], [],
    ['ESTADO DE RESULTADOS (gestión, base de causación)', ''], ['Ingresos operacionales', R.tIng], ...R.ingresos.map(([c, v]) => ['   ' + c, v]),
    ['(−) Costos directos de operación', R.tCosto], ...R.G.COSTO.map(([c, v]) => ['   ' + c, v]), ['= Utilidad bruta', R.bruta],
    ['(−) Gastos de administración y ventas', R.tAdmin], ...R.G.ADMIN.map(([c, v]) => ['   ' + c, v]), ['(−) Depreciación de equipos', R.dep], ['= Utilidad operacional', R.oper],
    ['(−) Gastos financieros', R.tFin], ['= Utilidad antes de impuestos', R.antes], ['(−) Impuestos pagados', R.tImp], ['= Utilidad neta', R.neta], [],
    ['Compras de equipos y activos', R.tActivo], ['Retenciones practicadas por clientes', R.retenciones], ['IVA generado', R.ivaGen], ['IVA de compras deducibles', R.ivaDesc], [],
    ['SALDOS AL ' + z, ''], ...K.cuentas.map((c) => [c.nombre + ' (' + (CU_TIPOS[c.tipo] || c.tipo) + ')', saldoCuenta(c, z)]),
    ['Por reembolsar a socios', P.socios], ['Préstamos por pagar', P.prestamos],
    ['Cartera por cobrar (hoy)', vivos('INGRESO').reduce((s, d) => s + saldo(d), 0)], ['Cuentas por pagar (hoy)', vivos('GASTO').reduce((s, d) => s + saldo(d), 0)], [],
    ['Cifras de gestión a partir de lo registrado en la app; no reemplazan la contabilidad oficial.']];
  const wsR = X.utils.aoa_to_sheet(res); wsR['!cols'] = [{ wch: 58 }, { wch: 18 }];
  Object.keys(wsR).forEach((k) => { if (k[0] !== '!' && wsR[k].t === 'n') wsR[k].z = '#,##0'; });
  X.utils.book_append_sheet(wb, wsR, 'Resumen');
  const docs = (cl) => K.docs.filter((d) => d.clase === cl && en(d.fecha)).sort((x, y) => (x.fecha + x.id < y.fecha + y.id ? -1 : 1));
  const I = docs('INGRESO');
  hoja('Ingresos', ['Código', 'Fecha', 'Vence', 'No. factura', 'Cliente', 'NIT', 'Categoría', 'Concepto', 'Cotización', 'Base', 'IVA', 'Total', 'Ret. fuente', 'ReteIVA', 'ReteICA', 'Estampillas', 'Otras deducciones', 'Neto', 'Recaudado', 'Saldo', 'Estado', 'Notas'],
    I.map((d) => [d.id, d.fecha, d.vence, d.numero, d.tercero, d.nit, d.categoria, d.concepto, d.cotId, d.base, d.iva, d.total, d.ret.fuente, d.ret.iva, d.ret.ica, d.ret.estampillas, d.ret.otras, d.neto, d.pagado, saldo(d), ests(d), d.nota]),
    [13, 11, 11, 12, 30, 15, 22, 40, 13, 13, 11, 13, 11, 11, 11, 11, 11, 13, 13, 13, 10, 30], [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const G = docs('GASTO');
  hoja('Gastos', ['Código', 'Fecha', 'Vence', 'No. factura', 'Proveedor', 'NIT', 'Categoría', 'Grupo', 'Concepto', 'Cotización', 'Base', 'IVA', 'Otros impuestos', 'Total', 'Retenciones', 'Neto', 'Pagado', 'Saldo', 'Estado', 'Tipo de soporte', 'Deducible', 'Soporte', 'Notas'],
    G.map((d) => [d.id, d.fecha, d.vence, d.numero, d.tercero, d.nit, d.categoria, GRUPOS[grupoDe(d.categoria)], d.concepto, d.cotId, d.base, d.iva, d.otros, d.total, d.retTotal, d.neto, d.pagado, saldo(d), ests(d), SOP[d.tipoSoporte] || '', d.deducible ? 'Sí' : 'No',
      d.soporte ? 'Ver soporte' : d.sinSoporte ? 'Sin soporte' + (d.motivoSin ? ': ' + d.motivoSin : '') : 'Falta', d.nota]),
    [13, 11, 11, 12, 30, 15, 28, 26, 40, 13, 13, 11, 11, 13, 12, 13, 13, 13, 10, 22, 9, 22, 30], [10, 11, 12, 13, 14, 15, 16, 17], { 21: (i) => (G[i].soporte ? G[i].soporte.url : '') });
  const F = flujos().filter((f) => en(f.fecha) && f.doc);
  hoja('Recaudos y pagos', ['Fecha', 'Tipo', 'Documento', 'No. factura', 'Tercero', 'Cuenta', 'Valor', 'Referencia'],
    F.map((f) => [f.fecha, f.clase === 'REC' ? 'Recaudo' : 'Pago', f.doc.id, f.doc.numero, f.doc.tercero, (cuenta(f.cuenta) || {}).nombre || '', Math.abs(f.valor), f.pago.ref]), [11, 10, 13, 12, 30, 26, 14, 26], [6]);
  const M = K.movs.filter((m) => en(m.fecha)).sort((x, y) => (x.fecha < y.fecha ? -1 : 1));
  hoja('Movimientos', ['Código', 'Fecha', 'Tipo', 'Cuenta', 'Hacia', 'Valor', 'Tercero', 'Concepto', 'Soporte', 'Notas'],
    M.map((m) => [m.id, m.fecha, (MV[m.tipo] || [m.tipo])[0], (cuenta(m.cuenta) || {}).nombre || '', (cuenta(m.destino) || {}).nombre || '', m.valor, m.tercero, m.concepto, m.soporte ? 'Ver soporte' : '', m.nota]),
    [13, 11, 28, 26, 26, 14, 26, 36, 12, 30], [5], { 8: (i) => (M[i].soporte ? M[i].soporte.url : '') });
  hoja('Cuentas', ['Cuenta', 'Tipo', 'Referencia', 'Saldo inicial', 'Fecha saldo inicial', 'Saldo al ' + z],
    K.cuentas.map((c) => [c.nombre, CU_TIPOS[c.tipo] || c.tipo, c.ref, c.saldoIni || 0, c.fechaIni, saldoCuenta(c, z)]), [30, 30, 18, 14, 16, 16], [3, 5]);
  const pend = (cl) => vivos(cl).filter((d) => saldo(d) > 0.5).map((d) => [d.id, d.fecha, d.vence, d.numero, d.tercero, d.nit, d.concepto || d.categoria, d.neto, d.pagado, saldo(d), ests(d)]);
  const cabP = ['Código', 'Fecha', 'Vence', 'No. factura', 'Tercero', 'NIT', 'Concepto', 'Neto', 'Pagado', 'Saldo', 'Estado'], anP = [13, 11, 11, 12, 30, 15, 36, 13, 13, 13, 10];
  hoja('Cartera', cabP, pend('INGRESO'), anP, [7, 8, 9]);
  hoja('Por pagar', cabP, pend('GASTO'), anP, [7, 8, 9]);
  const nombre = `${emp.replace(/[\\/:*?"<>|]/g, '-')} - Contabilidad ${a} a ${z}.xlsx`;
  return { wb, nombre, b64: X.write(wb, { type: 'base64', bookType: 'xlsx' }) };
}

/* ============================================================ eventos */
document.addEventListener('click', (e) => {
  const V = e.target.closest('#v-contabilidad'); if (!V) return;
  const tab = e.target.closest('[data-tab]'); if (tab) { K.tab = tab.dataset.tab; K.q = ''; pintar(); return; }
  const inf = e.target.closest('[data-inf]'); if (inf) { K.inf = inf.dataset.inf; pintar(); return; }
  const b = e.target.closest('[data-ct]');
  if (b) {
    const a = b.dataset.ct; e.stopPropagation();
    if (a === 'gasto') return abrirDoc({ clase: 'GASTO', fecha: hoy(), tercero: '', nit: '', categoria: 'Transporte y combustible', concepto: '', cotId: '', numero: '', base: 0, iva: 0, otros: 0, ret: {}, tipoSoporte: 'FACTURA_ELECTRONICA', deducible: true, pagos: [] });
    if (a === 'ingreso') return abrirDoc({ clase: 'INGRESO', fecha: hoy(), tercero: '', nit: '', categoria: 'Inspección CCTV', concepto: '', cotId: '', numero: '', base: 0, iva: 0, otros: 0, ret: {}, tipoSoporte: 'FACTURA_ELECTRONICA', pagos: [] });
    if (a === 'exportar') return exportar();
    if (a === 'reportes') return elegirReportes();
    if (a === 'importar-elegir') return elegirImportar();
    if (a === 'importar') return importar(b.dataset.clase);
    if (a === 'drive') { const w = window.open('', '_blank'); HR.apiOk('contCarpeta').then((r) => { if (w) w.location.href = r.url; else window.open(r.url, '_blank', 'noopener'); }).catch((err) => { if (w) w.close(); HR.toast(esc(err.message), 'err'); }); return; }
    if (a === 'per') { const d = Number(b.dataset.d); if (K.modo === 'mes') K.mes = sumMes(K.mes, d); else K.anio = String(Number(K.anio) + d); pintar(); return; }
    if (a === 'modo') { K.modo = b.dataset.m; pintar(); return; }
    if (a === 'hoy') { K.mes = hoy().slice(0, 7); K.anio = hoy().slice(0, 4); pintar(); return; }
    if (a === 'pagar') return pagar(b.dataset.id);
    if (a === 'abonar-socio') return abonarSocio(b.dataset.id);
    if (a === 'cuenta') return abrirCuenta(b.dataset.id ? cuenta(b.dataset.id) : (b.dataset.tipo ? { tipo: b.dataset.tipo, nombre: b.dataset.tipo === 'BANCO' ? 'Banco de la empresa' : b.dataset.tipo === 'CAJA' ? 'Caja menor' : '' } : null));
    if (a === 'cuentas-base') return cuentasBase();
    if (a === 'mov') return abrirMov({ tipo: 'APORTE', fecha: hoy(), cuenta: cuentaDefecto(false), destino: '', valor: 0 });
    if (a === 'reembolso') return abrirMov({ tipo: 'REEMBOLSO', fecha: hoy(), cuenta: cuentaEmpresa(), destino: b.dataset.cu, valor: Number(b.dataset.v) || -saldoCuenta(cuenta(b.dataset.cu)), concepto: b.dataset.docRef ? 'Devolución del préstamo · ' + b.dataset.docRef : 'Devolución del préstamo del socio' });
    if (a === 'aj-guardar') return guardarAjustes();
    if (a === 'cat-mas') { $('#aj-cats').insertAdjacentHTML('beforeend', catFila({ n: '', g: 'ADMIN' }, $$('.ct-catf').length)); $$('.ct-catf [data-cn]').pop().focus(); return; }
    if (a === 'cat-quitar') { b.closest('.ct-catf').remove(); return; }
    return;
  }
  const cu = e.target.closest('[data-cu]'); if (cu) { K.cuenta = K.cuenta === cu.dataset.cu ? '' : cu.dataset.cu; pintar(); return; }
  const doc = e.target.closest('[data-doc]'); if (doc) { const d = K.docs.find((x) => x.id === doc.dataset.doc); if (d) abrirDoc(d); return; }
  const mv = e.target.closest('[data-mov]'); if (mv) { const m = K.movs.find((x) => x.id === mv.dataset.mov); if (m) abrirMov(m); }
});
document.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !e.target.closest) return; const x = e.target.closest('#v-contabilidad [data-doc], #v-contabilidad [data-mov], #v-contabilidad .ct-cu .ed'); if (x && x === e.target) { e.preventDefault(); x.click(); } });

Object.assign(HRMod, { contab });
HR.contab = { K, resultados, flujos, saldoCuenta, posicion, num, estado };   /* para diagnóstico y pruebas */
})();
