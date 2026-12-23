/* Copia el programa web (../analisis) a www/ para empaquetarlo dentro de la app.
   Así la app abre y funciona sin señal en campo. Se excluyen el servidor (Apps Script) y el video de demostración.
   En la copia de la app se ajusta la política de contenido para permitir el puente nativo de Capacitor. */
'use strict';
const fs = require('fs'), path = require('path');
const ORIGEN = path.join(__dirname, '..', '..', 'analisis'), DESTINO = path.join(__dirname, '..', 'www');
const EXCLUIR = new Set(['servidor', 'app', path.join('demo', 'tramo-demo.mp4')]);
fs.rmSync(DESTINO, { recursive: true, force: true });
(function copiar(rel) {
  const o = path.join(ORIGEN, rel), d = path.join(DESTINO, rel);
  if (EXCLUIR.has(rel)) return;
  if (fs.statSync(o).isDirectory()) { fs.mkdirSync(d, { recursive: true }); fs.readdirSync(o).forEach((n) => copiar(path.join(rel, n))); }
  else fs.copyFileSync(o, d);
})('');
const idx = path.join(DESTINO, 'index.html');
let h = fs.readFileSync(idx, 'utf8');
h = h.replace("script-src 'self' 'wasm-unsafe-eval'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
fs.writeFileSync(idx, h);
console.log('Programa web copiado a www/');
