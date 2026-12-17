#!/usr/bin/env node
// Láminas antes/después del Templo de Santo Domingo (#407) con three + Playwright (Chromium sin GPU).
// Misma cámara y escala a la izquierda (maqueta actual de public/models) y a la derecha (propuesta.glb).
// Línea roja: huella 8878 del templo; línea gris: huella 7107 del Museo Pedro Coronel; franjas grises: calles.
// Suelo plano a la altura de la esquina más baja de la huella (la app asienta la maqueta igual).
// Uso: node docs/design/ciudad-3d/santo-domingo-407/propuesta.mjs && node docs/design/ciudad-3d/santo-domingo-407/render.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import { huella, toLocal } from '../../../../scripts/lib-maqueta.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'); // el de la máquina o el del proyecto

const ROOT = new URL('../../../../', import.meta.url);
const AQUI = new URL('./', import.meta.url);
const c = toLocal(22.77651, -102.573223);
const rel = (p) => p.map((q) => [q.x - c.x, q.z - c.z]);
const calles = JSON.parse(readFileSync(new URL('public/data/centro-calles.json', ROOT), 'utf8')).roads
  .map((r) => r.p.map(([lng, lat]) => toLocal(lat, lng)).map((q) => [q.x - c.x, q.z - c.z]))
  .filter((p) => p.some(([x, z]) => Math.hypot(x, z) < 160));
const datos = { templo: rel(huella(8878)), museo: rel(huella(7107)), calles };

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
const [antes, despues] = await Promise.all([carga('/public/models/monumentos/santo-domingo.glb'), carga('/docs/design/ciudad-3d/santo-domingo-407/propuesta.glb')]);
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
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ color: '#cfc6b6' }));
  suelo.rotation.x = -Math.PI / 2; s.add(suelo);
  const franja = new THREE.MeshLambertMaterial({ color: '#9a9690' });
  for (const p of D.calles) for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L + 5, 5), franja);
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.position.set((a[0] + b[0]) / 2, 0.03, (a[1] + b[1]) / 2); s.add(m);
  }
  const linea = (p, color, y) => { const g = new THREE.BufferGeometry().setFromPoints([...p, p[0]].map(([x, z]) => new THREE.Vector3(x, y, z))); s.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color }))); };
  linea(D.museo, '#6b6460', 0.08); linea(D.templo, '#d11', 0.1);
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
  escenas.forEach((s, i) => { r.render(s, camara(vista)); g.drawImage(r.domElement, i * (W + 30), 50); g.fillText((i ? 'Después (propuesta)' : 'Antes (maqueta actual)'), i * (W + 30) + 8, 34); });
  g.font = '16px sans-serif'; g.fillStyle = '#6b6460'; g.fillText(titulo, W * 2 + 30 - g.measureText(titulo).width - 8, 34);
  return out.toDataURL('image/jpeg', 0.88);
};
window.listo = true;
</script></body></html>`;

// Centro de la fachada en el marco del templo: u = −27, v = 2 → coordenadas locales.
const ang = Math.atan2(-0.857, 0.516);
const fx = -27 * Math.cos(ang) - 2 * Math.sin(ang), fz = -27 * Math.sin(ang) + 2 * Math.cos(ang);
const VISTAS = {
  frente: [{ rumbo: 211, dist: 78, alto: 9, mira: [fx, 13, fz], fov: 38 }, 'Frente desde la plazuela (rumbo 211°)'],
  oblicua: [{ rumbo: 160, dist: 120, alto: 55, mira: [0, 10, 0], fov: 38 }, 'Oblicua desde el sureste'],
  planta: [{ orto: 48 }, 'Planta (norte arriba)'],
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
