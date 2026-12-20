#!/usr/bin/env node
// Láminas antes/después del Palacio de Gobierno (#405) con three + Playwright (Chromium sin GPU).
// Misma cámara y escala a la izquierda (maqueta actual de public/models) y a la derecha (propuesta.glb).
// Línea roja: huella 8714 del Palacio; negra: huellas de la Catedral; naranja: explanada de la Plaza de
// Armas aproximada (explanada.mjs explica de dónde sale); gris claro: otras huellas; franjas grises: calles.
// El suelo es el relieve de public/data/centro-terreno (sin cambios), con y = 0 en la esquina más baja de
// la huella 8714, que es donde la app asienta la maqueta. Cifras de planta: medidas.json (medir.mjs).
// Uso: node docs/design/ciudad-3d/palacio-gobierno-405/propuesta.mjs && node docs/design/ciudad-3d/palacio-gobierno-405/render.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import { huella, toLocal, fromLocal } from '../../../../scripts/lib-maqueta.mjs';
import { EXPLANADA } from './explanada.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'); // el de la máquina o el del proyecto

const ROOT = new URL('../../../../', import.meta.url);
const AQUI = new URL('./', import.meta.url);
const c = toLocal(22.776051, -102.571708);
const rel = (p) => p.map((q) => [q.x - c.x, q.z - c.z]);
const calles = JSON.parse(readFileSync(new URL('public/data/centro-calles.json', ROOT), 'utf8')).roads
  .map((r) => r.p.map(([lng, lat]) => toLocal(lat, lng)).map((q) => [q.x - c.x, q.z - c.z]))
  .filter((p) => p.some(([x, z]) => Math.hypot(x, z) < 160));
const meta = JSON.parse(readFileSync(new URL('public/data/centro-terreno.json', ROOT), 'utf8'));
const bin = readFileSync(new URL('public/data/centro-terreno.bin', ROOT));
const v16 = new Uint16Array(bin.buffer, bin.byteOffset, bin.length / 2);
const alt = (lat, lng) => { // bilineal, como el muestreo de la app
  const [W, S, E, N] = meta.bbox;
  const fx = ((lng - W) / (E - W)) * (meta.cols - 1), fy = ((N - lat) / (N - S)) * (meta.rows - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const g = (x, y) => v16[y * meta.cols + x] / 10;
  return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
};
const BASE = Math.min(...huella(8714).map((p) => { const ll = fromLocal(p); return alt(ll.lat, ll.lng); }));
const cota = (x, z) => { const ll = fromLocal({ x: x + c.x, z: z + c.z }); return Math.round((alt(ll.lat, ll.lng) - BASE) * 100) / 100; };
const PASO = 2, RADIO = 160;
const relieve = [];
for (let z = -RADIO; z <= RADIO; z += PASO) for (let x = -RADIO; x <= RADIO; x += PASO) relieve.push(cota(x, z));
/** Polilínea subdividida cada metro y pegada al relieve: [[x, y, z], ...]. */
const pegada = (p, cerrada) => {
  const q = cerrada ? [...p, p[0]] : p, out = [];
  for (let i = 0; i + 1 < q.length; i++) {
    const [a, b] = [q[i], q[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; out.push([x, cota(x, z), z]); }
  }
  const u = q[q.length - 1]; out.push([u[0], cota(u[0], u[1]), u[1]]);
  return out;
};
const medidas = JSON.parse(readFileSync(new URL('medidas.json', AQUI), 'utf8'));
const datos = {
  templo: pegada(rel(huella(8714)), true), museo: [8821, 8826, 8827].map((id) => pegada(rel(huella(id)), true)), calles: calles.map((p) => pegada(p, false)),
  vecinos: JSON.parse(readFileSync(new URL('public/data/centro-edificios.json', ROOT), 'utf8')).buildings
    .map((b, i) => [i, rel(b.p.map(([lng, lat]) => toLocal(lat, lng)))])
    .filter(([i, p]) => ![8714, 8821, 8826, 8827].includes(i) && p.some(([x, z]) => Math.hypot(x, z) < 90))
    .map(([, p]) => pegada(p, true)),
  explanada: pegada(EXPLANADA, true), templo2: rel(huella(8714)), museo2: rel(huella(8821)), explanada2: EXPLANADA, relieve, PASO, RADIO, medidas,
};

const tipos = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.html': 'text/html' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  try {
    const body = path === '/' ? PAGINA : readFileSync(new URL('.' + path, ROOT));
    res.writeHead(200, { 'content-type': tipos[extname(path)] ?? 'text/html' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const port = server.address().port;

const PAGINA = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const D = ${JSON.stringify(datos)};
const loader = new GLTFLoader();
const carga = (u) => new Promise((ok, mal) => loader.load(u, (g) => ok(g.scene), undefined, mal));
const [antes, despues] = await Promise.all([carga('/public/models/monumentos/palacio-de-gobierno.glb'), carga('/docs/design/ciudad-3d/palacio-gobierno-405/propuesta.glb')]);
for (const s of [antes, despues]) s.traverse((o) => { if (o.isMesh) { o.geometry.computeVertexNormals(); o.material.flatShading = true; o.material.needsUpdate = true; } });
const W = 760, H = 620;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
r.outputColorSpace = THREE.SRGBColorSpace;
function escena(modelo) {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#dfe6ea');
  s.add(new THREE.HemisphereLight('#ffffff', '#b9a991', 1.6));
  const sol = new THREE.DirectionalLight('#ffffff', 2.2); sol.position.set(-60, 120, 80); s.add(sol);
  // Relieve real (centro-terreno), y = 0 en la esquina más baja de la huella del templo.
  const n = (2 * D.RADIO) / D.PASO + 1;
  const geo = new THREE.PlaneGeometry(2 * D.RADIO, 2 * D.RADIO, n - 1, n - 1); geo.rotateX(-Math.PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const ix = Math.round((pa.getX(i) + D.RADIO) / D.PASO), iz = Math.round((pa.getZ(i) + D.RADIO) / D.PASO); pa.setY(i, D.relieve[iz * n + ix]); }
  geo.computeVertexNormals();
  s.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#cfc6b6' })));
  // Calles: franjas de 5 m pegadas al relieve.
  const v = [];
  for (const p of D.calles) for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]]; const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const nx = (-(b[2] - a[2]) / L) * 2.5, nz = ((b[0] - a[0]) / L) * 2.5;
    const A1 = [a[0] + nx, a[1] + 0.06, a[2] + nz], A2 = [a[0] - nx, a[1] + 0.06, a[2] - nz], B1 = [b[0] + nx, b[1] + 0.06, b[2] + nz], B2 = [b[0] - nx, b[1] + 0.06, b[2] - nz];
    v.push(...A1, ...B1, ...B2, ...A1, ...B2, ...A2);
  }
  const gc = new THREE.BufferGeometry(); gc.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gc.computeVertexNormals();
  s.add(new THREE.Mesh(gc, new THREE.MeshLambertMaterial({ color: '#9a9690', side: THREE.DoubleSide })));
  const linea = (p, color, dy) => { const g = new THREE.BufferGeometry().setFromPoints(p.map(([x, y, z]) => new THREE.Vector3(x, y + dy, z))); s.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color }))); };
  for (const p of D.vecinos) linea(p, '#8a817a', 0.1); // otras huellas: muestran qué lados son medianeros
  for (const p of D.museo) linea(p, '#3b3633', 0.12);
  linea(D.explanada, '#e07b00', 0.2); linea(D.templo, '#d11', 0.15);
  s.add(modelo.clone());
  return s;
}
const escenas = [escena(antes), escena(despues)];
const camara = (vista) => {
  if (vista.orto) { const k = vista.orto; const c = new THREE.OrthographicCamera(-k * W / H, k * W / H, k, -k, 1, 1000); c.position.set(0, 300, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0); return c; }
  const c = new THREE.PerspectiveCamera(vista.fov ?? 40, W / H, 1, 2000);
  const az = vista.rumbo * Math.PI / 180; // rumbo desde el que mira: 0 = norte, 90 = este
  c.position.set(vista.mira[0] + Math.sin(az) * vista.dist, vista.alto, vista.mira[2] - Math.cos(az) * vista.dist);
  c.lookAt(...vista.mira); return c;
};
window.lamina = (vista, titulo) => {
  const out = document.createElement('canvas'); out.width = W * 2 + 30; out.height = H + 60;
  const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#4A403A'; g.font = 'bold 24px sans-serif';
  escenas.forEach((s, i) => {
    r.render(s, camara(vista)); g.drawImage(r.domElement, i * (W + 30), 50); g.fillText((i ? 'Después (propuesta)' : 'Antes (maqueta actual)'), i * (W + 30) + 8, 34);
    if (vista.orto) rotulos(g, vista.orto, i * (W + 30), 50, D.medidas[i ? 'propuesta' : 'actual']);
  });
  g.font = '16px sans-serif'; g.fillStyle = '#6b6460'; g.fillText(titulo, W * 2 + 30 - g.measureText(titulo).width - 8, 34);
  return out.toDataURL('image/jpeg', 0.88);
};
// Rótulos de la planta (cámara ortogonal, norte arriba): huellas, plazuela y cifras de medidas.json.
function rotulos(g, k, ox, oy, m) {
  const px = (x, z) => [ox + W / 2 + (x * H) / (2 * k), oy + H / 2 + (z * H) / (2 * k)];
  const centro = (P) => P.reduce(([a, b], [x, z]) => [a + x / P.length, b + z / P.length], [0, 0]);
  const texto = (t, x, z, color, bold) => { const [u, v] = px(x, z); g.font = (bold ? 'bold ' : '') + '15px sans-serif'; const w = g.measureText(t).width; g.fillStyle = 'rgba(255,255,255,.82)'; g.fillRect(u - w / 2 - 4, v - 14, w + 8, 20); g.fillStyle = color; g.fillText(t, u - w / 2, v + 1); };
  const [tx, tz] = centro(D.templo2), [mx, mz] = centro(D.museo2);
  const [ex, ez] = centro(D.explanada2);
  texto('Palacio · huella 8714 (' + D.medidas.huella + ' m²)', tx + 14, tz - 8, '#b00', true);
  texto('Catedral', mx, mz, '#3b3633', true);
  texto('Plaza de Armas (contorno aprox.)', ex + 6, ez + 10, '#b35f00', true);
  texto('← fachada (rumbo 283°)', -45, -4, '#4A403A', false);
  g.font = '15px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(ox + 8, oy + 8, 370, 50);
  g.fillStyle = '#4A403A'; g.fillText('Planta ' + m.planta + ' m² · fuera de la huella ' + m.fuera + ' m²', ox + 16, oy + 28);
  g.fillText('Sobre la explanada ' + m.sobreExplanada + ' m² · ' + m.bytes.toLocaleString('es-MX') + ' bytes · ' + m.triangulos + ' triángulos', ox + 16, oy + 50);
  g.font = 'bold 24px sans-serif';
}
window.listo = true;
</script></body></html>`;

// Centro de la fachada poniente (punto medio entre sus esquinas, ver propuesta.mjs).
const [fx, fz] = [(-30.0 - 20.7) / 2, (14.6 - 25.5) / 2];
const VISTAS = {
  frente: [{ rumbo: 283, dist: 70, alto: 6, mira: [fx, 7, fz], fov: 40 }, 'Frente desde la Plaza de Armas (rumbo 283°)'],
  oblicua: [{ rumbo: 240, dist: 110, alto: 50, mira: [0, 6, 0], fov: 38 }, 'Oblicua desde el suroeste, sobre la plaza'],
  planta: [{ orto: 56 }, 'Planta (norte arriba)'],
};

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => window.listo, null, { timeout: 60000 });
for (const [nombre, [vista, titulo]] of Object.entries(VISTAS)) {
  const url = await page.evaluate(([v, t]) => window.lamina(v, t), [vista, titulo]);
  writeFileSync(new URL(`antes-despues-${nombre}.jpg`, AQUI), Buffer.from(url.split(',')[1], 'base64'));
  console.error(`antes-despues-${nombre}.jpg`);
}
await browser.close();
server.close();
