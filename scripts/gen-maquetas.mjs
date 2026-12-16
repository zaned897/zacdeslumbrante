#!/usr/bin/env node
// Genera maquetas low-poly de monumentos de la ciudad 3D (#226: #335–#342 y #349–#352).
// Cada maqueta parte de sus huellas reales de public/data/centro-edificios.json (extruidas, así
// quedan alineadas con calles y relieve) y le suma las formas que la hacen reconocible: torres,
// cúpulas, arcos, el ruedo de la plaza de toros. Sin huella (cimas y ruinas), se arma con
// medidas a ojo alrededor del punto del catálogo y con un zócalo que baja al terreno.
// PROTO: alturas y proporciones a ojo, sin medición ni fotos de referencia. Son maquetas de
// volumen: las sustituye el modelo hecho a mano de cada issue cuando llegue.
// Uso: node scripts/gen-maquetas.mjs [id ...]   (escribe los .glb e imprime las entradas del registro)
// glTF: Y arriba, 1 unidad = 1 m, piso en y = 0, origen en `position`; con rotación 0, +X al este y
// −Z al norte (igual que gen-monumento-prueba.mjs). Sin compresión: el chequeo acepta glTF plano.
import { readFileSync, writeFileSync } from 'node:fs';

const LICENSE = 'CC0 1.0; medidas de las huellas de Overture Maps y OpenStreetMap (ODbL 1.0)';
const AUTHOR = 'Maqueta generada con scripts/gen-maquetas.mjs (zacdeslumbrante)';

// Colores de la maqueta (COLORS de threeOsmEngine.ts) en lineal, como los pide glTF.
const toLinear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
const COLORES = {
  cantera: '#C98B78', // cantera rosa
  caliza: '#E7DCC9', // piedra caliza
  carbon: '#4A403A', // carbón colonial: herrería, bronce, bocamina
  terracota: '#B5653E', // tejas y cúpulas de azulejo
};

// Proyección local de la ciudad 3D: x al este y z al sur, en metros (la de gen-monumento-prueba).
const ORIGIN = { lat: 22.7754, lng: -102.5724 };
const M_LAT = 111320;
const M_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toLocal = ([lng, lat]) => ({ x: (lng - ORIGIN.lng) * M_LNG, z: -(lat - ORIGIN.lat) * M_LAT });
const fromLocal = ({ x, z }) => ({ lat: ORIGIN.lat - z / M_LAT, lng: ORIGIN.lng + x / M_LNG });

const BUILDINGS = JSON.parse(readFileSync(new URL('../public/data/centro-edificios.json', import.meta.url), 'utf8')).buildings;
const huella = (i) => {
  const p = BUILDINGS[i].p.map(toLocal);
  const [a, b] = [p[0], p.at(-1)];
  return Math.hypot(a.x - b.x, a.z - b.z) < 0.01 ? p.slice(0, -1) : p;
};

/** Envolvente convexa (cadena monótona). */
function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out.at(-2), out.at(-1), q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

/** Rectángulo de área mínima, con el eje largo en u. */
function minRect(points) {
  const h = hull(points);
  let best = null;
  h.forEach((a, i) => {
    const b = h[(i + 1) % h.length];
    const ang = Math.atan2(b.z - a.z, b.x - a.x);
    const [c, s] = [Math.cos(ang), Math.sin(ang)];
    const us = points.map((q) => q.x * c + q.z * s);
    const vs = points.map((q) => -q.x * s + q.z * c);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ang, u0, u1, v0, v1 };
  });
  if (best.u1 - best.u0 < best.v1 - best.v0) {
    const { u0, u1, v0, v1 } = best;
    Object.assign(best, { ang: best.ang + Math.PI / 2, u0: v0, u1: v1, v0: -u1, v1: -u0 });
  }
  const [c, s] = [Math.cos(best.ang), Math.sin(best.ang)];
  const u = (best.u0 + best.u1) / 2;
  const v = (best.v0 + best.v1) / 2;
  return { ang: best.ang, center: { x: u * c - v * s, z: u * s + v * c }, len: best.u1 - best.u0, wid: best.v1 - best.v0 };
}

/** Triangula un polígono simple (orejas). Devuelve índices locales. */
function earcut(poly) {
  const n = poly.length;
  const area = poly.reduce((s, p, i) => s + p.x * poly[(i + 1) % n].z - poly[(i + 1) % n].x * p.z, 0);
  const idx = [...Array(n).keys()];
  if (area < 0) idx.reverse();
  const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const out = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const [i0, i1, i2] = [idx[(k + idx.length - 1) % idx.length], idx[k], idx[(k + 1) % idx.length]];
      const [a, b, c] = [poly[i0], poly[i1], poly[i2]];
      if (cross(a, b, c) <= 1e-9) continue;
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && inside(poly[j], a, b, c))) continue;
      out.push(i0, i1, i2);
      idx.splice(k, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(...idx);
  return { tris: out, ccw: area >= 0 };
}

/** Una maqueta en construcción: geometría por material. */
class Maqueta {
  constructor() {
    this.partes = Object.fromEntries(Object.keys(COLORES).map((k) => [k, { pos: [], idx: [] }]));
  }
  tri(mat, a, b, c) {
    const { pos, idx } = this.partes[mat];
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    idx.push(base, base + 1, base + 2);
  }
  quad(mat, a, b, c, d) {
    this.tri(mat, a, b, c);
    this.tri(mat, a, c, d);
  }
  /** Prisma sobre un polígono (x, z) entre y0 e y1, con tapa arriba (sin piso). */
  prism(mat, poly, y0, y1, techo = mat) {
    const { tris, ccw } = earcut(poly);
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const [p, q] = ccw ? [poly[i], poly[(i + 1) % n]] : [poly[(i + 1) % n], poly[i]];
      // Visto desde arriba con z al sur, ccw en (x, z) es horario: la cara mira afuera así.
      this.quad(mat, [p.x, y0, p.z], [p.x, y1, p.z], [q.x, y1, q.z], [q.x, y0, q.z]);
    }
    for (let k = 0; k < tris.length; k += 3) {
      const [a, b, c] = [poly[tris[k]], poly[tris[k + 1]], poly[tris[k + 2]]];
      if (ccw) this.tri(techo, [a.x, y1, a.z], [c.x, y1, c.z], [b.x, y1, b.z]);
      else this.tri(techo, [a.x, y1, a.z], [b.x, y1, b.z], [c.x, y1, c.z]);
    }
  }
  /** Sólido de revolución: perfil [[y, radio], ...] que puede terminar en punta (radio 0). */
  revolve(mat, cx, cz, perfil, lados = 8) {
    for (let i = 0; i + 1 < perfil.length; i++) {
      const [[y0, r0], [y1, r1]] = [perfil[i], perfil[i + 1]];
      for (let k = 0; k < lados; k++) {
        const a0 = (2 * Math.PI * k) / lados + Math.PI / lados;
        const a1 = (2 * Math.PI * (k + 1)) / lados + Math.PI / lados;
        const P = (r, y, a) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
        if (r1 === 0) this.tri(mat, P(r0, y0, a0), P(0, y1, 0), P(r0, y0, a1));
        else this.quad(mat, P(r0, y0, a0), P(r1, y1, a0), P(r1, y1, a1), P(r0, y0, a1));
      }
    }
  }
  /** Anillo (graderías): radios r0 < r1, de y0 a y1. */
  ring(mat, cx, cz, r0, r1, y0, y1, lados = 24) {
    for (let k = 0; k < lados; k++) {
      const [a, b] = [(2 * Math.PI * k) / lados, (2 * Math.PI * (k + 1)) / lados];
      const P = (r, y, t) => [cx + r * Math.cos(t), y, cz + r * Math.sin(t)];
      this.quad(mat, P(r1, y0, a), P(r1, y1, a), P(r1, y1, b), P(r1, y0, b));
      this.quad(mat, P(r0, y0, b), P(r0, y1, b), P(r0, y1, a), P(r0, y0, a));
      this.quad(mat, P(r0, y1, a), P(r0, y1, b), P(r1, y1, b), P(r1, y1, a));
    }
  }
}

/** Marco de un edificio: u a lo largo, v a lo ancho, centrado en `c`, girado `ang`. */
function marco(c, ang) {
  const [co, si] = [Math.cos(ang), Math.sin(ang)];
  return {
    pt: (u, v) => ({ x: c.x + u * co - v * si, z: c.z + u * si + v * co }),
    rect(u0, u1, v0, v1) {
      return [this.pt(u0, v0), this.pt(u1, v0), this.pt(u1, v1), this.pt(u0, v1)];
    },
  };
}

/** Caja en el marco: rectángulo (u, v) extruido de y0 a y1. */
const caja = (m, f, mat, u0, u1, v0, v1, y0, y1, techo) => m.prism(mat, f.rect(u0, u1, v0, v1), y0, y1, techo);

/** Torre de campanario: cuerpos que se angostan y remate. */
function torre(m, f, u, v, lado, alto, remate = 'cupulin') {
  const s = lado / 2;
  caja(m, f, 'cantera', u - s, u + s, v - s, v + s, 0, alto * 0.62);
  caja(m, f, 'cantera', u - s * 0.78, u + s * 0.78, v - s * 0.78, v + s * 0.78, alto * 0.62, alto * 0.8);
  caja(m, f, 'caliza', u - s * 0.56, u + s * 0.56, v - s * 0.56, v + s * 0.56, alto * 0.8, alto * 0.9);
  const p = f.pt(u, v);
  if (remate === 'aguja') m.revolve('carbon', p.x, p.z, [[alto * 0.9, s * 0.78], [alto * 1.45, 0]], 8);
  else m.revolve('terracota', p.x, p.z, [[alto * 0.9, s * 0.5], [alto * 0.95, s * 0.48], [alto, 0]], 8);
}

/** Cúpula de crucero con tambor y linterna. */
function cupula(m, p, base, r) {
  m.revolve('cantera', p.x, p.z, [[base, r], [base + r * 0.7, r]], 8);
  m.revolve('terracota', p.x, p.z, [[base + r * 0.7, r], [base + r * 1.2, r * 0.86], [base + r * 1.55, r * 0.5], [base + r * 1.7, 0]], 8);
  m.revolve('caliza', p.x, p.z, [[base + r * 1.62, r * 0.22], [base + r * 2.0, r * 0.22], [base + r * 2.2, 0]], 6);
}

/** Zócalo de cantera que baja al terreno para las maquetas sin huella en pendiente. */
const zocalo = (m, f, u0, u1, v0, v1) => caja(m, f, 'cantera', u0, u1, v0, v1, -10, 0.5, 'caliza');

/** Iglesia: nave con techo, cúpula y torres en la fachada (u0, el extremo `fachada`). */
function iglesia(m, f, { len, wid, nave, torres = 2, torreH, cupulaR, remate, fachada = -1 }) {
  const [u0, u1] = [-len / 2, len / 2];
  const [v0, v1] = [-wid / 2, wid / 2];
  caja(m, f, 'cantera', u0, u1, v0, v1, 0, nave, 'caliza');
  const front = fachada < 0 ? u0 : u1;
  const lado = Math.min(wid * 0.32, 8);
  const tu = front - fachada * -1 * (lado / 2);
  if (torres >= 1) torre(m, f, tu, v1 - lado / 2, lado, torreH, remate);
  if (torres >= 2) torre(m, f, tu, v0 + lado / 2, lado, torreH, remate);
  if (cupulaR) cupula(m, f.pt(-fachada * len * 0.3, 0), nave, cupulaR);
}

const SPECS = {
  // #335 · Palacio de Gobierno, lado oriente de la Plaza de Armas: casona de dos plantas con patio.
  'palacio-de-gobierno': {
    issue: 335, buildingIds: [8714], poiId: 'plaza-armas', focus: { heading: 250, tilt: 58, range: 320 },
    build(m, r, f) {
      caja(m, f, 'cantera', -r.len / 2, r.len / 2, -r.wid / 2, r.wid / 2, 0, 13, 'caliza');
      // pretil y cornisa de caliza, y el cuerpo central de la fachada un poco más alto
      caja(m, f, 'caliza', -r.len / 2, r.len / 2, -r.wid / 2 - 0.4, -r.wid / 2 + 1.2, 13, 14.2);
      caja(m, f, 'caliza', -r.len / 2, r.len / 2, r.wid / 2 - 1.2, r.wid / 2 + 0.4, 13, 14.2);
      caja(m, f, 'cantera', -6, 6, -r.wid / 2 - 0.6, -r.wid / 2 + 3, 0, 16, 'caliza');
    },
    footprint: true,
  },
  // #336 · Mercado González Ortega: dos niveles, el de arriba con estructura de hierro.
  'mercado-gonzalez-ortega': {
    issue: 336, buildingIds: [8897], poiId: 'mercado-gonzalez-ortega', focus: { heading: 135, tilt: 58, range: 320 },
    build(m, r, f, poly) {
      m.prism('cantera', poly, 0, 6, 'caliza');
      caja(m, f, 'caliza', -r.len / 2 + 2, r.len / 2 - 2, -r.wid / 2 + 2, r.wid / 2 - 2, 6, 11, 'carbon');
      for (let u = -r.len / 2 + 6; u <= r.len / 2 - 6; u += 8) caja(m, f, 'carbon', u - 0.4, u + 0.4, -r.wid / 2 + 1.6, r.wid / 2 - 1.6, 11, 12.2);
    },
  },
  // #337 · Teatro Fernando Calderón: neoclásico, fachada con cuerpo central y ático.
  'teatro-calderon': {
    issue: 337, buildingIds: [7077], poiId: 'teatro-calderon', focus: { heading: 60, tilt: 58, range: 320 },
    build(m, r, f, poly) {
      m.prism('cantera', poly, 0, 15, 'caliza');
      caja(m, f, 'caliza', r.len / 2 - 4, r.len / 2 + 0.6, -r.wid * 0.22, r.wid * 0.22, 0, 20, 'cantera');
      // techo bajo a cuatro aguas sobre la sala
      m.revolve('carbon', 0, 0, [[15, Math.min(r.len, r.wid) * 0.42], [19, 0]], 4);
    },
  },
  // #338 · Templo de Santo Domingo: barroco, una torre, cúpula.
  'santo-domingo': {
    issue: 338, buildingIds: [8878], poiId: 'parroquia-santo-domingo', focus: { heading: 210, tilt: 58, range: 320 },
    build(m, r, f) {
      iglesia(m, f, { len: r.len, wid: r.wid * 0.62, nave: 17, torres: 1, torreH: 34, cupulaR: 6.5 });
      caja(m, f, 'cantera', -r.len * 0.1, r.len * 0.2, -r.wid / 2, r.wid / 2, 0, 15, 'caliza');
    },
  },
  // #339 · Museo Pedro Coronel: antiguo colegio jesuita de dos plantas con patio.
  'museo-pedro-coronel': {
    issue: 339, buildingIds: [7107], poiId: 'museo-pedro-coronel', focus: { heading: 135, tilt: 58, range: 340 },
    build(m, r, f, poly) {
      m.prism('cantera', poly, 0, 12, 'caliza');
      caja(m, f, 'caliza', -r.len / 2 + 6, r.len / 2 - 6, -r.wid / 2 + 6, r.wid / 2 - 6, 12, 12.6, 'terracota');
    },
  },
  // #340 · Ex Templo de San Agustín: nave, cúpula y el arranque de su torre.
  'san-agustin': {
    issue: 340, buildingIds: [7033], poiId: 'ex-templo-de-san-agustin', focus: { heading: 135, tilt: 58, range: 320 },
    build(m, r, f) {
      iglesia(m, f, { len: r.len, wid: r.wid * 0.7, nave: 17, torres: 1, torreH: 22, cupulaR: 7, fachada: 1 });
      caja(m, f, 'cantera', -r.len / 2, r.len / 2, -r.wid / 2, -r.wid * 0.35, 0, 10, 'caliza');
    },
  },
  // #341 · Museo Rafael Coronel: ruinas del ex convento de San Francisco (muros sin techo y torre).
  'museo-rafael-coronel': {
    issue: 341, buildingIds: [], poiId: 'museo-rafael-coronel', focus: { heading: 135, tilt: 58, range: 300 },
    rect: { len: 46, wid: 14, ang: 0 },
    build(m, r, f) {
      zocalo(m, f, -r.len / 2 - 2, r.len / 2 + 12, -r.wid / 2 - 2, r.wid / 2 + 14);
      const g = 1.4;
      caja(m, f, 'cantera', -r.len / 2, r.len / 2, -r.wid / 2, -r.wid / 2 + g, 0, 13);
      caja(m, f, 'cantera', -r.len / 2, r.len / 2, r.wid / 2 - g, r.wid / 2, 0, 11);
      caja(m, f, 'cantera', r.len / 2 - g, r.len / 2, -r.wid / 2, r.wid / 2, 0, 9);
      caja(m, f, 'cantera', -r.len / 2, -r.len / 2 + g * 1.5, -r.wid / 2, r.wid / 2, 0, 17);
      torre(m, f, -r.len / 2 + 3, -r.wid / 2 - 3, 6, 24);
      // claustro: arcos al sur de la nave
      for (let u = -r.len / 2 + 4; u < r.len / 2 + 8; u += 5) caja(m, f, 'caliza', u, u + 1.2, r.wid / 2 + 10, r.wid / 2 + 11.2, 0, 6);
      caja(m, f, 'caliza', -r.len / 2 + 4, r.len / 2 + 9, r.wid / 2 + 10, r.wid / 2 + 11.2, 6, 7);
    },
  },
  // #342 · Acueducto El Cubo: arquería de medio punto junto a la Alameda.
  'acueducto-el-cubo': {
    issue: 342, buildingIds: [], poiId: 'acueducto-el-cubo', focus: { heading: 100, tilt: 62, range: 300 },
    // Corre por el borde poniente de la plaza de toros (huella 6661), con su mismo rumbo (~7° al
    // este del norte); el punto del catálogo queda en el extremo norte. PROTO: largo a ojo.
    position: { lat: 22.76907 - 30 / 111320, lng: -102.57606 - 1.5 / (111320 * Math.cos((22.769 * Math.PI) / 180)) },
    rect: { len: 110, wid: 2.4, ang: -((90 - 6.8) * Math.PI) / 180 },
    build(m, r, f) {
      const vano = 7;
      const n = Math.floor(r.len / vano);
      const u0 = (-n * vano) / 2;
      caja(m, f, 'cantera', u0, u0 + n * vano, -1.2, 1.2, 9.5, 12, 'caliza');
      for (let k = 0; k <= n; k++) {
        const u = u0 + k * vano;
        caja(m, f, 'cantera', u - 1.1, u + 1.1, -1.3, 1.3, -4, 9.5);
        // dovelas: escalones que cierran el arco
        if (k < n) for (const [d, y] of [[1.1, 8], [2.0, 8.9], [2.9, 9.4]]) caja(m, f, 'cantera', u + d, u + vano - d, -1.2, 1.2, y, 9.5);
      }
    },
  },


  // #349 · Parroquia de Fátima: neogótica, dos torres con agujas.
  'parroquia-fatima': {
    issue: 349, buildingIds: [5795], poiId: 'parroquia-fatima', focus: { heading: 135, tilt: 58, range: 320 },
    build(m, r, f) {
      iglesia(m, f, { len: Math.max(r.len, 34), wid: Math.max(r.wid, 16), nave: 18, torres: 2, torreH: 32, remate: 'aguja' });
      // techo a dos aguas de la nave
      const [l, w] = [Math.max(r.len, 34), Math.max(r.wid, 16)];
      const a = f.pt(-l / 2 + 7, 0), b = f.pt(l / 2, 0);
      const e = (u, v, y) => { const p = f.pt(u, v); return [p.x, y, p.z]; };
      m.quad('carbon', e(-l / 2 + 7, -w / 2, 18), e(-l / 2 + 7, 0, 24), e(l / 2, 0, 24), e(l / 2, -w / 2, 18));
      m.quad('carbon', e(l / 2, w / 2, 18), e(l / 2, 0, 24), e(-l / 2 + 7, 0, 24), e(-l / 2 + 7, w / 2, 18));
      void a; void b;
    },
  },
  // #350 · Antigua Plaza de Toros San Pedro (hoy hotel): ruedo, graderías y fachada.
  'plaza-toros-san-pedro': {
    issue: 350, buildingIds: [6661], focus: { heading: 315, tilt: 62, range: 340 },
    build(m, r, f, poly, c) {
      m.prism('cantera', poly, 0, 3, 'caliza');
      m.ring('cantera', c.x, c.z, 17, 27, 0, 9);
      m.ring('caliza', c.x, c.z, 26, 27.6, 9, 11);
      m.ring('terracota', c.x, c.z, 16.4, 17, 0, 1.6);
    },
  },
  // #351 · Museo Francisco Goitia: antigua casa de gobernadores entre jardines.
  'museo-francisco-goitia': {
    issue: 351, buildingIds: [5766], poiId: 'museo-francisco-goitia', focus: { heading: 135, tilt: 58, range: 300 },
    build(m, r, f, poly) {
      m.prism('cantera', poly, 0, 9, 'caliza');
      caja(m, f, 'cantera', r.len / 2 - 8, r.len / 2 - 2, -r.wid / 2 + 2, -r.wid / 2 + 8, 9, 14, 'terracota');
      for (let u = -r.len / 2 + 3; u < r.len / 2 - 2; u += 4.5) caja(m, f, 'caliza', u, u + 1, -r.wid / 2 - 3, -r.wid / 2 - 2, 0, 4.5);
      caja(m, f, 'caliza', -r.len / 2 + 3, r.len / 2 - 2, -r.wid / 2 - 3, -r.wid / 2, 4.5, 5.2);
    },
  },
  // #352 · Entrada de la Mina El Edén: fachada de acceso y bocamina en el Cerro del Grillo.
  'mina-el-eden': {
    issue: 352, buildingIds: [], poiId: 'mina-el-eden', focus: { heading: 90, tilt: 55, range: 280 },
    rect: { len: 18, wid: 10, ang: 0 },
    build(m, r, f) {
      zocalo(m, f, -r.len / 2 - 2, r.len / 2 + 2, -r.wid / 2 - 2, r.wid / 2 + 2);
      caja(m, f, 'cantera', -r.len / 2, r.len / 2, -r.wid / 2, r.wid / 2, 0, 7, 'caliza');
      caja(m, f, 'caliza', -4, 4, -r.wid / 2 - 1, -r.wid / 2 + 0.2, 0, 9, 'cantera');
      // bocamina: hueco oscuro en arco
      caja(m, f, 'carbon', -2, 2, -r.wid / 2 - 1.15, -r.wid / 2 - 1, 0, 4.2);
      caja(m, f, 'carbon', -1.4, 1.4, -r.wid / 2 - 1.15, -r.wid / 2 - 1, 4.2, 5);
      // malacate de carbón junto a la entrada
      caja(m, f, 'carbon', r.len / 2 - 4, r.len / 2 - 3.4, -1, -0.4, 7, 14);
      caja(m, f, 'carbon', r.len / 2 - 4, r.len / 2 - 3.4, 2.4, 3, 7, 14);
      caja(m, f, 'carbon', r.len / 2 - 4.2, r.len / 2 - 3.2, -1, 3, 13.4, 14.2);
    },
  },
};

/** Escribe el .glb (sin compresión) y devuelve bytes y triángulos. */
function glb(m, nombre) {
  const mats = Object.keys(COLORES).filter((k) => m.partes[k].idx.length);
  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  let offset = 0;
  const push = (typed, target) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (buf.length % 4)) % 4;
    chunks.push(buf, Buffer.alloc(pad));
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    offset += buf.length + pad;
    return bufferViews.length - 1;
  };
  let triangulos = 0;
  const primitives = mats.map((mat, i) => {
    const { pos, idx } = m.partes[mat];
    const p = new Float32Array(pos);
    const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, j) => j % 3 === k)));
    const max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, j) => j % 3 === k)));
    accessors.push({ bufferView: push(p, 34962), componentType: 5126, count: p.length / 3, type: 'VEC3', min, max });
    const big = pos.length / 3 > 65535;
    accessors.push({ bufferView: push(big ? new Uint32Array(idx) : new Uint16Array(idx), 34963), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
    triangulos += idx.length / 3;
    // Sin normales: el visor las calcula planas, como en una maqueta.
    return { attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1, material: i };
  });
  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: '2.0', generator: 'zacdeslumbrante gen-maquetas', copyright: 'CC0 1.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: nombre, mesh: 0 }],
    meshes: [{ name: nombre, primitives }],
    materials: mats.map((n) => ({ name: n, pbrMetallicRoughness: { baseColorFactor: [...toLinear(COLORES[n]), 1], metallicFactor: 0, roughnessFactor: 1 } })),
    buffers: [{ byteLength: bin.length }],
    bufferViews,
    accessors,
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(json.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return { bytes: Buffer.concat([header, jh, json, bh, bin]), triangulos };
}

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
const PLACES_POS = {
  'museo-rafael-coronel': { lat: 22.78209, lng: -102.57034 },
  'acueducto-el-cubo': { lat: 22.76907, lng: -102.57606 },
  'mina-el-eden': { lat: 22.7778, lng: -102.5794 },
};

export function generar(id) {
  const spec = SPECS[id];
  const m = new Maqueta();
  let center;
  let r;
  let poly = null;
  if (spec.buildingIds.length) {
    const pts = spec.buildingIds.flatMap(huella);
    r = minRect(pts);
    center = r.center;
    poly = spec.buildingIds.length === 1 ? huella(spec.buildingIds[0]) : hull(pts);
  } else {
    const pos = spec.position ?? PLACES_POS[id];
    center = toLocal([pos.lng, pos.lat]);
    r = { ...spec.rect };
  }
  // Todo se dibuja en coordenadas relativas al centro (el origen del modelo).
  const rel = poly?.map((q) => ({ x: q.x - center.x, z: q.z - center.z }));
  const f = marco({ x: 0, z: 0 }, r.ang);
  spec.build(m, r, f, rel, { x: 0, z: 0 });
  const { bytes, triangulos } = glb(m, id);
  const pos = fromLocal(center);
  const entrada = {
    id,
    buildingIds: spec.buildingIds,
    model: `/models/monumentos/${id}.glb`,
    position: { lat: round(pos.lat, 6), lng: round(pos.lng, 6) },
    rotation: 0,
    scale: 1,
    license: LICENSE,
    author: AUTHOR,
    ...(spec.poiId ? { poiId: spec.poiId } : {}),
    focus: spec.focus,
  };
  return { bytes, triangulos, entrada, issue: spec.issue };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPECS);
  const entradas = [];
  for (const id of ids) {
    const { bytes, triangulos, entrada, issue } = generar(id);
    writeFileSync(new URL(`../public/models/monumentos/${id}.glb`, import.meta.url), bytes);
    console.error(`#${issue} ${id}.glb: ${bytes.length} bytes, ${triangulos} triángulos`);
    entradas.push(entrada);
  }
  console.log(JSON.stringify(entradas, null, 2));
}
