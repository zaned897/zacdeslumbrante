#!/usr/bin/env node
// Láminas antes/después del Acueducto El Cubo (#411) con three + Playwright (Chromium sin GPU).
// Misma cámara y escala a la izquierda (maqueta actual de public/models) y a la derecha (propuesta.glb).
// El suelo es el relieve de public/data/centro-terreno (sin cambios), con y = 0 en la altura del punto
// del registro: la app asienta así una maqueta sin huellas. Franjas grises: calles; línea gris: huella
// 6661 de la plaza de toros (hoy hotel), junto a la arquería. Encima, sin relieve: eje completo del
// acueducto en OSM (azul, punteado), tramo propuesto (terracota) con sus dos extremos, y nombres de calle.
// Uso: node docs/design/ciudad-3d/acueducto-411/propuesta.mjs && node docs/design/ciudad-3d/acueducto-411/medir.mjs \
//      && node docs/design/ciudad-3d/acueducto-411/render.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import { huella, toLocal, fromLocal } from '../../../../scripts/lib-maqueta.mjs';
import { EJE, CRUCES, CALLES, TRAMO, enEje } from './trazo.mjs';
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
const PASO = 2, R = 140;
const relieve = [];
for (let z = -R; z <= R; z += PASO) for (let x = -R; x <= R; x += PASO) relieve.push(Math.round(cota(x, z) * 100) / 100);
const rel = (p) => p.map((q) => [q.x - c.x, q.z - c.z]);
const calles = JSON.parse(readFileSync(new URL('public/data/centro-calles.json', ROOT), 'utf8')).roads
  .map((r) => r.p.map(([lng, lat]) => toLocal(lat, lng)).map((q) => [q.x - c.x, q.z - c.z]))
  .filter((p) => p.some(([x, z]) => Math.hypot(x, z) < 130));
const calles2 = calles.map((p) => p.map(([x, z]) => [x, z, cota(x, z)]));
// Corte del terreno por el eje de OSM (s = 30 a 210 m desde su extremo sur), para el alzado: ahí se ve
// dónde nacen los apoyos.
const perfil = [];
for (let k = 30; k <= 210; k += 1) { const [x, z] = enEje(k); perfil.push([x, z, Math.round(cota(x, z) * 100) / 100]); }
const [S0, S1] = [enEje(TRAMO[0]), enEje(TRAMO[1])];
const MEDIO = [(S0[0] + S1[0]) / 2, (S0[1] + S1[1]) / 2];
const RUMBO = ((Math.atan2(S1[0] - S0[0], -(S1[1] - S0[1])) * 180) / Math.PI + 360) % 360; // del eje, hacia el norte
const OESTE = (RUMBO + 270) % 360; // de frente al costado poniente
const ejeOSM = []; for (let k = 0; k <= 266; k += 2) ejeOSM.push(enEje(k));
const enS = (k, dy = 0) => { const [x, z] = enEje(k); return [x, cota(x, z) + dy, z]; };
const medidas = JSON.parse(readFileSync(new URL('medidas.json', AQUI), 'utf8'));
const datos = { toros: rel(huella(6661)), calles: calles2, relieve, PASO, R, perfil, ejeOSM, tramo: [S0, S1], medidas };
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
  const out = document.createElement('canvas'); out.width = W * 2 + 30; out.height = H + 90;
  const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#4A403A'; g.font = 'bold 24px sans-serif';
  (vista.alzado ? cortes : escenas).forEach((s, i) => {
    const cam = camara(vista); r.render(s, cam); g.drawImage(r.domElement, i * (W + 30), 50);
    g.fillStyle = '#4A403A'; g.font = 'bold 24px sans-serif';
    g.fillText((i ? 'Después (propuesta)' : 'Antes (maqueta actual)'), i * (W + 30) + 8, 34);
    g.save(); g.beginPath(); g.rect(i * (W + 30), 50, W, H); g.clip();
    capa(g, cam, vista.capa ?? {}, i * (W + 30), 50);
    if (vista.orto) cifras(g, i * (W + 30), 50, D.medidas[i ? 'propuesta' : 'actual']);
    g.restore();
  });
  g.font = '17px sans-serif'; g.fillStyle = '#6b6460'; g.fillText(titulo, 8, H + 78);
  return out.toDataURL('image/jpeg', 0.88);
};
// Líneas y rótulos en coordenadas del mundo, proyectados con la cámara de cada vista.
function capa(g, cam, { lineas = [], textos = [] }, ox, oy) {
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const px = ([x, y, z]) => { const v = new THREE.Vector3(x, y, z).project(cam); return [ox + (v.x + 1) * W / 2, oy + (1 - v.y) * H / 2]; };
  for (const l of lineas) {
    g.beginPath(); l.p.map(px).forEach(([u, v], k) => (k ? g.lineTo(u, v) : g.moveTo(u, v)));
    g.strokeStyle = l.color; g.lineWidth = l.ancho ?? 2; g.setLineDash(l.guion ?? []); g.stroke(); g.setLineDash([]);
  }
  for (const t of textos) {
    const [u, v] = px(t.p); g.font = (t.bold ? 'bold ' : '') + '14px sans-serif';
    const w = g.measureText(t.t).width, x0 = t.izq ? u + 6 : t.der ? u - w - 6 : u - w / 2;
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x0 - 4, v - 14, w + 8, 20);
    g.fillStyle = t.color ?? '#4A403A'; g.fillText(t.t, x0, v + 1);
  }
}
function cifras(g, ox, oy, m) {
  const calles = Object.values(m.apoyosEnCalles).reduce((a, b) => a + b, 0).toFixed(1);
  g.font = '15px sans-serif'; g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(ox + 8, oy + 8, 372, 72);
  g.fillStyle = '#4A403A';
  g.fillText('Planta ' + m.planta + ' m² · ' + m.bytes.toLocaleString('es-MX') + ' bytes · ' + m.triangulos + ' triángulos', ox + 16, oy + 28);
  g.fillText('Sobre el eje de OSM: s = ' + m.tramoSobreElEje[0] + ' a ' + m.tramoSobreElEje[1] + ' m (' + m.largo + ' m de 266)', ox + 16, oy + 50);
  g.fillText('Apoyos en el arroyo de las calles: ' + calles + ' m²', ox + 16, oy + 72);
}
window.listo = true;
</script></body></html>`;

// Capas: eje de OSM completo (azul punteado), tramo propuesto (terracota), extremos y calles que cruza.
const sobre = (p, dy) => p.map(([x, z]) => [x, cota(x, z) + dy, z]);
const eje = { p: sobre(ejeOSM, 0.4), color: '#2f6f9f', ancho: 2, guion: [8, 6] };
const corto = (t) => t.replace('Avenida', 'Av.').replace(' (calzada sur)', '').replace(' (calzada norte)', '');
const rotCruces = (dy, lado) => CRUCES.filter((k) => !k.nombre.includes('calzada norte'))
  .map((k) => ({ t: corto(k.nombre) + (k.nombre.includes('González') ? ' (2 calzadas)' : ''), p: enS(k.s, dy), color: '#6b6460', ...lado }));
const [SA, SB] = medidas.propuesta.tramoSobreElEje; // donde empieza y termina la propuesta sobre el eje
const extremos = (dy, lado = {}) => [
  { t: `extremo sur (s = ${Math.round(SA)} m): a ${(SA - 59.2).toFixed(0)} m del C. del Triunfo`, p: enS(SA, dy), color: '#c0532b', bold: true, ...lado },
  { t: `extremo norte (s = ${Math.round(SB)} m): a ${(180.6 - SB).toFixed(0)} m de Av. G. Ortega`, p: enS(SB, dy), color: '#c0532b', bold: true, ...lado },
];
// Cota del tramo en planta: paralela al eje, 9 m al poniente, con marcas en los dos extremos.
const perp = (k, d) => { const [a, b] = [enEje(k - 1), enEje(k + 1)]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const [x, z] = enEje(k); return [x + (d * (b[1] - a[1])) / L, 0, z - (d * (b[0] - a[0])) / L]; };
const cota9 = [{ p: [SA, SB].map((k) => perp(k, 9)), color: '#c0532b', ancho: 2 }, ...[SA, SB].map((k) => ({ p: [perp(k, 4), perp(k, 12)], color: '#c0532b', ancho: 2 }))];
// Ancho del arroyo medido a lo largo del eje (con el medio ancho supuesto de trazo.mjs).
const dl = (P, x, z) => { let d = Infinity; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1]; const L = (bx - ax) ** 2 + (bz - az) ** 2 || 1; const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L)); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); } return d; };
const arroyos = CALLES.map((k) => { const ss = []; for (let q = 20; q <= 220; q += 0.2) { const [x, z] = enEje(q); if (dl(k.p, x, z) < k.medio) ss.push(q); } return [Math.min(...ss), Math.max(...ss)]; });
const barras = arroyos.map(([a, b]) => ({ p: [enS(a, 0.05), enS(b, 0.05)], color: '#555', ancho: 6 }));
const calleLineas = CALLES.map((k) => ({ p: sobre(k.p, 0.3), color: '#6b6460', ancho: 1 }));
const VISTAS = {
  longitudinal: [{ alzado: 64, rumbo: OESTE, mira: enS(126, 4), capa: {
    lineas: barras, textos: [
      ...CRUCES.filter((k) => !k.nombre.includes('andador') && !k.nombre.includes('Rayón')).map((k) => ({ t: corto(k.nombre).replace('Av. González Ortega', 'G. Ortega') + (k.nombre.includes('calzada') ? (k.nombre.includes('sur') ? ' sur' : ' norte') : ''), p: enS(k.s, -5 - (k.nombre.includes('norte') ? 5 : 0)), color: '#6b6460', ...(k.nombre.includes('Triunfo') ? { der: true } : { izq: true }) })),
      { t: '▼ extremo sur', p: enS(SA, 9), color: '#c0532b', bold: true }, { t: '▼ extremo norte', p: enS(SB, 14), color: '#c0532b', bold: true },
    ] } }, `Alzado desde el poniente (rumbo ${Math.round(OESTE)}°), sin perspectiva, con el corte del terreno por el eje de OSM (norte a la izquierda)`],
  'alzado-norte': [{ alzado: 18, rumbo: OESTE, mira: enS(181, 5), capa: {
    lineas: barras, textos: [
      { t: '▲ G. Ortega (calzada sur)', p: enS(180.6, -3.5), color: '#6b6460' }, { t: '▲ G. Ortega (calzada norte)', p: enS(194.4, -3.5), color: '#6b6460' },
      { t: '▼ extremo norte de la propuesta', p: enS(SB, 13.5), color: '#c0532b', bold: true },
    ] } }, 'Detalle del extremo norte (alzado desde el poniente): barras oscuras, arroyo de cada calzada (medio ancho supuesto 3.5 m)'],
  oblicua: [{ rumbo: 235, dist: 150, alto: 45, aPie: true, mira: [MEDIO[0], 4, MEDIO[1]], fov: 40, capa: { textos: [{ t: '▼ extremo sur de la propuesta', p: enS(SA, 9), color: '#c0532b', bold: true }, { t: '▼ extremo norte de la propuesta', p: enS(SB, 14), color: '#c0532b', bold: true }] } }, 'Oblicua desde el suroeste'],
  planta: [{ orto: 105, centro: [0, 10], capa: {
    lineas: [...calleLineas, eje, ...cota9],
    textos: [...rotCruces(0, { izq: true }).map((t) => ({ ...t, p: [t.p[0] + 4, 0, t.p[2]] })), ...extremos(0, { izq: true }).map((t) => ({ ...t, t: '◀ ' + t.t, p: [t.p[0] + 5, 0, t.p[2]] })),
      { t: 'Plaza de toros (huella 6661, hoy hotel)', p: [45, 0, 32], color: '#4A403A' },
      { t: 'eje del acueducto en OSM (266 m)', p: [ejeOSM[125][0] + 6, 0, ejeOSM[125][1]], color: '#2f6f9f', izq: true }],
  } }, 'Planta (norte arriba): azul punteado, eje completo del acueducto en OSM; cota terracota, tramo de la propuesta'],
};
for (const [, [v]] of Object.entries(VISTAS)) if (v.aPie) { const az = (v.rumbo * Math.PI) / 180; v.alto += cota(v.mira[0] + Math.sin(az) * v.dist, v.mira[2] - Math.cos(az) * v.dist); }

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
