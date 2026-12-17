#!/usr/bin/env node
// Láminas antes/después del Acueducto El Cubo (#411) con three + Playwright (Chromium sin GPU).
// Misma cámara y escala a la izquierda (maqueta actual de public/models) y a la derecha (propuesta.glb).
// El suelo es el relieve de public/data/centro-terreno (sin cambios), con y = 0 en la altura del punto
// del registro: la app asienta así una maqueta sin huellas. Franjas grises: calles; línea gris: huella
// 6661 de la plaza de toros (hoy hotel), junto a la arquería.
// Uso: node docs/design/ciudad-3d/acueducto-411/propuesta.mjs && node docs/design/ciudad-3d/acueducto-411/render.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import { huella, toLocal, fromLocal } from '../../../../scripts/lib-maqueta.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'); // el de la máquina o el del proyecto

const ROOT = new URL('../../../../', import.meta.url);
const AQUI = new URL('./', import.meta.url);
const POS = { lat: 22.768801, lng: -102.576075 }; // la del registro actual
const c = toLocal(POS.lat, POS.lng);
const ROOT0 = new URL('../../../../', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('public/data/centro-terreno.json', ROOT0), 'utf8'));
const bin = readFileSync(new URL('public/data/centro-terreno.bin', ROOT0));
const v16 = new Uint16Array(bin.buffer, bin.byteOffset, bin.length / 2);
const alt = (lat, lng) => { // bilineal, como el sampler de la app
  const [W, S, E, N] = meta.bbox;
  const fx = ((lng - W) / (E - W)) * (meta.cols - 1), fy = ((N - lat) / (N - S)) * (meta.rows - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const g = (x, y) => v16[y * meta.cols + x] / 10;
  return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
};
const BASE = alt(POS.lat, POS.lng);
const cota = (x, z) => { const ll = fromLocal({ x: x + c.x, z: z + c.z }); return alt(ll.lat, ll.lng) - BASE; };
const PASO = 2, R = 120;
const relieve = [];
for (let z = -R; z <= R; z += PASO) for (let x = -R; x <= R; x += PASO) relieve.push(Math.round(cota(x, z) * 100) / 100);
const rel = (p) => p.map((q) => [q.x - c.x, q.z - c.z]);
const calles = JSON.parse(readFileSync(new URL('public/data/centro-calles.json', ROOT), 'utf8')).roads
  .map((r) => r.p.map(([lng, lat]) => toLocal(lat, lng)).map((q) => [q.x - c.x, q.z - c.z]))
  .filter((p) => p.some(([x, z]) => Math.hypot(x, z) < 130));
const calles2 = calles.map((p) => p.map(([x, z]) => [x, z, cota(x, z)]));
// Corte del terreno por el eje (a 1.6 m al poniente), para el alzado: ahí se ve dónde nacen los apoyos.
const ANG = -((90 - 6.8) * Math.PI) / 180;
const perfil = [];
for (let u = -75; u <= 75; u += 1) {
  const [x, z] = [u * Math.cos(ANG) + 1.6 * Math.sin(ANG), u * Math.sin(ANG) - 1.6 * Math.cos(ANG)];
  perfil.push([x, z, Math.round(cota(x, z) * 100) / 100]);
}
const datos = { toros: rel(huella(6661)), calles: calles2, relieve, PASO, R, perfil };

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
const [antes, despues] = await Promise.all([carga('/public/models/monumentos/acueducto-el-cubo.glb'), carga('/docs/design/ciudad-3d/acueducto-411/propuesta.glb')]);
for (const s of [antes, despues]) s.traverse((o) => { if (o.isMesh) { o.geometry.computeVertexNormals(); o.material.flatShading = true; o.material.needsUpdate = true; } });
const W = 760, H = 620;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
r.outputColorSpace = THREE.SRGBColorSpace;
function escena(modelo, corte = false) {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#dfe6ea');
  s.add(new THREE.HemisphereLight('#ffffff', '#b9a991', 1.6));
  const sol = new THREE.DirectionalLight('#ffffff', 2.2); sol.position.set(-60, 120, 80); s.add(sol);
  const n = 2 * D.R / D.PASO + 1;
  const geo = new THREE.PlaneGeometry(2 * D.R, 2 * D.R, n - 1, n - 1); geo.rotateX(-Math.PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const [x, z] = [pa.getX(i), pa.getZ(i)]; const ix = Math.round((x + D.R) / D.PASO), iz = Math.round((z + D.R) / D.PASO); pa.setY(i, D.relieve[iz * n + ix]); }
  geo.computeVertexNormals();
  if (!corte) s.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#cfc6b6' })));
  else { // corte vertical del terreno por el eje
    const v = [];
    for (let i = 0; i + 1 < D.perfil.length; i++) {
      const [a, b] = [D.perfil[i], D.perfil[i + 1]];
      v.push(a[0], a[2], a[1], b[0], b[2], b[1], b[0], -15, b[1], a[0], a[2], a[1], b[0], -15, b[1], a[0], -15, a[1]);
    }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    s.add(new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: '#b9ab94', side: THREE.DoubleSide })));
    const lp = new THREE.BufferGeometry().setFromPoints(D.perfil.map(([x, z, y]) => new THREE.Vector3(x, y, z)));
    s.add(new THREE.Line(lp, new THREE.LineBasicMaterial({ color: '#4A403A' })));
    s.add(modelo.clone());
    return s;
  }
  const franja = new THREE.MeshLambertMaterial({ color: '#9a9690' });
  for (const p of D.calles) for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L + 5, 5), franja);
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.position.set((a[0] + b[0]) / 2, Math.max(a[2], b[2]) + 0.15, (a[1] + b[1]) / 2); s.add(m);
  }
  const linea = (p, color, y) => { const g = new THREE.BufferGeometry().setFromPoints([...p, p[0]].map(([x, z]) => new THREE.Vector3(x, y, z))); s.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color }))); };
  linea(D.toros, '#6b6460', 2.5);
  s.add(modelo.clone());
  return s;
}
const escenas = [escena(antes), escena(despues)];
const cortes = [escena(antes, true), escena(despues, true)];
const camara = (vista) => {
  if (vista.orto) { const k = vista.orto; const c = new THREE.OrthographicCamera(-k * W / H, k * W / H, k, -k, 1, 1000); c.position.set(vista.centro?.[0] ?? 0, 300, vista.centro?.[1] ?? 0); c.up.set(0, 0, -1); c.lookAt(vista.centro?.[0] ?? 0, 0, vista.centro?.[1] ?? 0); return c; }
  if (vista.alzado) { const k = vista.alzado; const c = new THREE.OrthographicCamera(-k * W / H, k * W / H, k, -k, 1, 2000); const az = vista.rumbo * Math.PI / 180;
    c.position.set(vista.mira[0] + Math.sin(az) * 400, vista.mira[1], vista.mira[2] - Math.cos(az) * 400); c.lookAt(...vista.mira); return c; }
  const c = new THREE.PerspectiveCamera(vista.fov ?? 40, W / H, 1, 2000);
  const az = vista.rumbo * Math.PI / 180; // rumbo desde el que mira: 0 = norte, 90 = este
  c.position.set(vista.mira[0] + Math.sin(az) * vista.dist, vista.alto, vista.mira[2] - Math.cos(az) * vista.dist);
  c.lookAt(...vista.mira); return c;
};
window.lamina = (vista, titulo) => {
  const out = document.createElement('canvas'); out.width = W * 2 + 30; out.height = H + 60;
  const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#4A403A'; g.font = 'bold 24px sans-serif';
  (vista.alzado ? cortes : escenas).forEach((s, i) => { r.render(s, camara(vista)); g.drawImage(r.domElement, i * (W + 30), 50); g.fillText((i ? 'Después (propuesta)' : 'Antes (maqueta actual)'), i * (W + 30) + 8, 34); });
  g.font = '16px sans-serif'; g.fillStyle = '#6b6460'; g.fillText(titulo, W * 2 + 30 - g.measureText(titulo).width - 8, 34);
  return out.toDataURL('image/jpeg', 0.88);
};
window.listo = true;
</script></body></html>`;

// El eje corre a rumbo ~7° (norte un poco al este); el punto del registro está a la mitad del tramo.
const VISTAS = {
  longitudinal: [{ alzado: 48, rumbo: 277, mira: [0, 12, 0] }, 'Alzado desde el poniente con corte del terreno (norte a la izquierda)'],
  oblicua: [{ rumbo: 235, dist: 120, alto: 30, mira: [0, 6, 0], fov: 40 }, 'Oblicua desde el suroeste'],
  planta: [{ orto: 70 }, 'Planta (norte arriba; gris: plaza de toros)'],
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
