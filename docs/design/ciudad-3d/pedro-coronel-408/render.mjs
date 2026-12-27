#!/usr/bin/env node
// Láminas antes/después del Museo Pedro Coronel (#408) con three + Playwright (Chromium sin GPU).
// Misma cámara y escala a la izquierda (maqueta actual de public/models) y a la derecha (propuesta.glb).
// Línea roja: huella 7107 del museo; negra: huella 8878 del Templo de Santo Domingo (su maqueta actual va en
// gris, solo como contexto); naranja: la plazuela de OpenStreetMap; gris claro: otras huellas; franjas
// grises: calles. Nombres de calle de OpenStreetMap (© colaboradores de OSM, ODbL), consultados el 2026-12-20.
// El suelo es el relieve de public/data/centro-terreno (sin cambios), con y = 0 en la esquina más baja de
// la huella 7107, que es donde la app asienta la maqueta. Cifras de planta: medidas.json (medir.mjs).
// Uso: node docs/design/ciudad-3d/pedro-coronel-408/propuesta.mjs && node docs/design/ciudad-3d/pedro-coronel-408/medir.mjs && node docs/design/ciudad-3d/pedro-coronel-408/render.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import { huella, toLocal, fromLocal, marco } from '../../../../scripts/lib-maqueta.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'); // el de la máquina o el del proyecto

const ROOT = new URL('../../../../', import.meta.url);
const AQUI = new URL('./', import.meta.url);
const c = toLocal(22.776316, -102.57372);
const [FA, FB] = [{ x: -7.2, z: 43.0 }, { x: 26.7, z: -2.7 }]; // esquinas de la fachada sureste (propuesta.mjs)
const f = marco(FA, Math.atan2(FB.z - FA.z, FB.x - FA.x)); // u a lo largo de la fachada (0 a 56.9 m); v > 0 hacia afuera
const uv = (u, v) => { const p = f.pt(u, v); return [p.x, p.z]; };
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
const BASE = Math.min(...huella(7107).map((p) => { const ll = fromLocal(p); return alt(ll.lat, ll.lng); }));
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
// Plazuela: way 633807020 de OpenStreetMap (place=square, «plazuela»), © colaboradores de OSM, ODbL 1.0,
// consultado el 2026-12-20; en metros relativos a la posición del museo.
const PLAZUELA = [[10.2, 22.4], [26.9, 0.1], [46.8, 12.5]];
// Maqueta actual del templo, como contexto: la app la asienta en la esquina más baja de su propia huella.
const ct = toLocal(22.77651, -102.573223);
const baseTemplo = Math.min(...huella(8878).map((p) => { const ll = fromLocal(p); return alt(ll.lat, ll.lng); })) - BASE;
const medidas = JSON.parse(readFileSync(new URL('medidas.json', AQUI), 'utf8'));
const datos = {
  templo: pegada(rel(huella(7107)), true), museo: [8878].map((id) => pegada(rel(huella(id)), true)), plazuela: pegada(PLAZUELA, true),
  vecino: [ct.x - c.x, baseTemplo, ct.z - c.z], calles: calles.map((p) => pegada(p, false)),
  vecinos: JSON.parse(readFileSync(new URL('public/data/centro-edificios.json', ROOT), 'utf8')).buildings
    .map((b, i) => [i, rel(b.p.map(([lng, lat]) => toLocal(lat, lng)))])
    .filter(([i, p]) => ![7107, 8878].includes(i) && p.some(([x, z]) => Math.hypot(x, z) < 90))
    .map(([, p]) => pegada(p, true)),
  templo2: rel(huella(7107)), museo2: rel(huella(8878)), plazuela2: PLAZUELA, rotulos: { portada: uv(28.4, 9), muro: [40, -14] }, relieve, PASO, RADIO, medidas,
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
const [antes, despues, vecino] = await Promise.all([carga('/public/models/monumentos/museo-pedro-coronel.glb'), carga('/docs/design/ciudad-3d/pedro-coronel-408/propuesta.glb'), carga('/public/models/monumentos/santo-domingo.glb')]);
vecino.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshLambertMaterial({ color: '#b9b4ae', flatShading: true }); });
vecino.position.set(...D.vecino);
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
  linea(D.plazuela, '#e07b00', 0.2); linea(D.templo, '#d11', 0.15);
  s.add(vecino.clone());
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
  const Q = D.rotulos;
  const [px2, pz2] = centro(D.plazuela2);
  texto('Museo · huella 7107 (' + D.medidas.huella + ' m²)', tx - 6, tz, '#b00', true);
  texto('Templo de Santo Domingo · 8878', mx + 6, mz - 6, '#3b3633', true);
  texto('Plazuela (OSM)', px2 + 4, pz2 + 8, '#b35f00', true);
  texto('↘ portada', Q.portada[0], Q.portada[1], '#4A403A', true);
  texto('muro común: ' + D.medidas.muroComunConTemplo + ' m, sin separación', Q.muro[0], Q.muro[1], '#3b3633', false);
  g.font = '15px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(ox + 8, oy + 8, 370, 50);
  g.fillStyle = '#4A403A'; g.fillText('Planta ' + m.planta + ' m² · fuera de la huella ' + m.fuera + ' m²', ox + 16, oy + 28);
  g.fillText('Sobre el templo ' + m.sobreTemplo + ' m² · ' + m.bytes.toLocaleString('es-MX') + ' bytes · ' + m.triangulos + ' triángulos', ox + 16, oy + 50);
  g.font = 'bold 24px sans-serif';
}
window.listo = true;
</script></body></html>`;

// Portada: al centro de la fachada sureste.
const [px, pz] = uv(28.4, 0);
const VISTAS = {
  frente: [{ rumbo: 126, dist: 70, alto: 5, aPie: true, mira: [px, 8, pz], fov: 40 }, 'Frente desde la plazuela (rumbo 126°)'],
  plazuela: [{ rumbo: 175, dist: 75, alto: 6, aPie: true, mira: [24, 9, 4], fov: 44 }, 'Desde el sur de la plazuela: museo a la izq., templo a la der.'],
  oblicua: [{ rumbo: 165, dist: 140, alto: 55, mira: [5, 6, 5], fov: 40 }, 'Oblicua desde el sureste'],
  planta: [{ orto: 64 }, 'Planta (norte arriba)'],
};

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => window.listo, null, { timeout: 60000 });
for (const [nombre, [vista, titulo]] of Object.entries(VISTAS)) {
  // En las vistas a pie de calle la altura de la cámara se cuenta desde el relieve donde está parada.
  if (vista.aPie) { const az = (vista.rumbo * Math.PI) / 180; vista.alto += cota(vista.mira[0] + Math.sin(az) * vista.dist, vista.mira[2] - Math.cos(az) * vista.dist); }
  const url = await page.evaluate(([v, t]) => window.lamina(v, t), [vista, titulo]);
  writeFileSync(new URL(`antes-despues-${nombre}.jpg`, AQUI), Buffer.from(url.split(',')[1], 'base64'));
  console.error(`antes-despues-${nombre}.jpg`);
}
await browser.close();
server.close();
