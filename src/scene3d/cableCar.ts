import type * as THREE from 'three';
import { setFootprints } from './buildingFocus';
import { parseCabinConfig, type CabinConfig } from './cableCabins';
import { addMast, addStation, CABLE_HALF_GAUGE_M, PieceKit, STATION_RAIL_M, type CableCarMaterials } from './cableCarModel';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { TRANSLATIONS } from '../data/i18n';
import type { Language } from '../types';
import type { SceneTimeOfDay } from '../types/scene3d';

interface Site { id: string; lat: number; lng: number }
interface CableCarFile {
  /** `buildingIds`: huellas de centro-edificios.json que ocupa la estación; la maqueta las sustituye. */
  stations: Array<Site & { elevationM: number; buildingIds: number[] }>;
  towers: Array<Site & { _mock: true }>;
  line: { lengthM: number };
}
export interface CableCarLayer {
  readonly cabinConfig: CabinConfig;
  /** Metros locales. Ambos ramales van de Grillo a Bufa; #263 invierte el segundo al volver. */
  readonly cables: readonly [readonly THREE.Vector3[], readonly THREE.Vector3[]];
  /** Posición del piso a la cota publicada; los extremos de cables son los puntos de embarque. */
  readonly stations: ReadonlyArray<{ id: string; position: THREE.Vector3; elevationM: number }>;
  setLanguage(language: Language): void;
  setTimeOfDay(time: SceneTimeOfDay): void;
  /** #275: ¿el toque cae en una estación o a pocos píxeles del cable? `pointer` en NDC. */
  pick(ray: THREE.Raycaster, camera: THREE.Camera, pointer: THREE.Vector2, size: { width: number; height: number }): boolean;
  /** #275: las etiquetas de estaciones y línea avisan al tocarlas. */
  onSelect(handler: (() => void) | null): void;
  /** Fuera mientras se mira el cielo, como los demás pines. */
  setLabelsVisible(visible: boolean): void;
  dispose(): void;
}

/** Tolerancia en píxeles para tocar el cable, que mide menos de un píxel a la distancia habitual. */
const CABLE_PICK_PX = 14;
/** Un mástil más lejos que esto de su estación ya estaría sobre la ciudad, donde no hay ninguno. */
const MAST_MAX_FROM_STATION_M = 40;
interface Options {
  T: typeof THREE;
  scene: THREE.Scene;
  project(lat: number, lng: number): { x: number; z: number };
  elevationY(elevationM: number): number;
  height(x: number, z: number): number;
  ground: THREE.Mesh;
  buildings: THREE.Mesh | null;
  /** Primer vértice de cada huella en `buildings` (como en monuments.ts). */
  starts: Int32Array;
}
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const site = (v: unknown): v is Record<string, unknown> & Site => record(v)
  && typeof v.id === 'string' && finite(v.lat) && finite(v.lng)
  && v.lat > 22.75 && v.lat < 22.80 && v.lng > -102.60 && v.lng < -102.54;

export function parseCableCarFile(value: unknown): CableCarFile {
  if (!record(value) || value._mock !== false || !Array.isArray(value.stations)
    || value.stations.length !== 2 || !value.stations.every(s => site(s)
      && finite(s.elevationM) && s.elevationM > 2300 && s.elevationM < 2800
      && Array.isArray(s.buildingIds) && s.buildingIds.every(id => Number.isInteger(id) && Number(id) >= 0))
    || value.stations[0].id !== 'grillo' || value.stations[1].id !== 'bufa'
    || !Array.isArray(value.towers) || value.towers.length !== 2
    || !value.towers.every(t => site(t) && t._mock === true)
    || value.towers[0].id !== 'P1' || value.towers[1].id !== 'P2'
    || !record(value.line) || !finite(value.line.lengthM)
    || value.line.lengthM <= 0 || value.line.lengthM > 2000) throw new Error('Formato teleferico.json inválido');
  parseCabinConfig(value);
  return value as unknown as CableCarFile;
}

/** Catenaria exacta con extremos a distinta altura y parámetro de tensión a en metros. */
export function catenaryY(t: number, length: number, y0: number, y1: number, a: number): number {
  const shift = length / 2 - a * Math.asinh((y1 - y0) / (2 * a * Math.sinh(length / (2 * a))));
  return y0 + a * (Math.cosh((t * length - shift) / a) - Math.cosh(shift / a));
}

interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number; top: number }
const overlaps = (a: Bounds, b: Bounds) => a.minX <= b.maxX && a.maxX >= b.minX
  && a.minZ <= b.maxZ && a.maxZ >= b.minZ;

function build(options: Options, data: CableCarFile): CableCarLayer {
  const { T, project, height } = options;
  const group = new T.Group(); group.name = 'cableCar';
  // PROTO #262: medidas, gálibo y tensión ilustrativos; cotas y estaciones del JSON.
  group.userData = { _mock: true, note: 'Estaciones ilustrativas; mástiles junto a su estación, en posición aproximada' };
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  const instances: THREE.InstancedMesh[] = [], labels: CSS2DObject[] = [];
  const lights: THREE.PointLight[] = [], stationGroups: THREE.Object3D[] = [];
  let selectHandler: (() => void) | null = null;
  const footprints = options.buildings?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const saved = new Map<number, Float32Array>(), replaced = data.stations.flatMap(s => s.buildingIds);
  let disposed = false;
  const dispose = () => {
    if (disposed) return; disposed = true;
    selectHandler = null;
    if (footprints) setFootprints(footprints, options.starts, saved, replaced, true);
    group.removeFromParent(); labels.forEach(l => l.element.remove()); lights.forEach(l => l.dispose());
    instances.forEach(m => m.dispose()); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
  };
  try {
    if (footprints) setFootprints(footprints, options.starts, saved, replaced, false);
    const stations = data.stations.map(s => {
      const p = project(s.lat, s.lng);
      return { id: s.id, elevationM: s.elevationM, position: new T.Vector3(p.x, options.elevationY(s.elevationM), p.z) };
    });
    const start = stations[0].position, end = stations[1].position;
    const direction = end.clone().sub(start).setY(0).normalize();
    const normal = new T.Vector3(-direction.z, 0, direction.x);
    const span = Math.hypot(end.x - start.x, end.z - start.z);
    if (span < 100 || span > 2000) throw new Error('Separación de estaciones inválida');
    const supports = [start.clone(), ...data.towers.map(t => {
      const p = project(t.lat, t.lng);
      const f = ((p.x - start.x) * direction.x + (p.z - start.z) * direction.z) / span;
      // Los dos apoyos reales están pegados a las estaciones: el cable cruza la ciudad de un solo tramo.
      if (f <= 0 || f >= 1) throw new Error('Mástil fuera de la línea');
      if (Math.min(f, 1 - f) * span > MAST_MAX_FROM_STATION_M) throw new Error('Mástil lejos de su estación');
      return new T.Vector3(p.x, f < 0.5 ? start.y : end.y, p.z);
    }), end.clone()];
    // Piso a cota real y cable ilustrativo a STATION_RAIL_M del piso. No se cambian las cotas para eludir obstáculos.
    supports.forEach(p => { p.y += STATION_RAIL_M; });
    if (supports[2].clone().sub(supports[1]).dot(direction) <= 0) throw new Error('Mástiles desordenados');
    const corridor: Bounds = { minX: Math.min(...supports.map(p => p.x)) - 12,
      maxX: Math.max(...supports.map(p => p.x)) + 12, minZ: Math.min(...supports.map(p => p.z)) - 12,
      maxZ: Math.max(...supports.map(p => p.z)) + 12, top: 0 };
    // Cotas conservadoras por triángulo de las mallas realmente dibujadas, no solo puntos muestreados.
    // Cada cilindro queda encima de TODOS los triángulos que toca su proyección ensanchada.
    const obstacles: Bounds[] = [];
    for (const mesh of [options.ground, options.buildings]) {
      if (!mesh) continue;
      mesh.updateWorldMatrix(true, false);
      const positions = mesh.geometry.getAttribute('position'), indices = mesh.geometry.index;
      const vertex = new T.Vector3();
      for (let i = 0; i < (indices?.count ?? positions.count); i += 3) {
        const b: Bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, top: -Infinity };
        for (let k = 0; k < 3; k++) {
          vertex.fromBufferAttribute(positions, indices ? indices.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
          b.minX = Math.min(b.minX, vertex.x); b.maxX = Math.max(b.maxX, vertex.x);
          b.minZ = Math.min(b.minZ, vertex.z); b.maxZ = Math.max(b.maxZ, vertex.z); b.top = Math.max(b.top, vertex.y);
        }
        // Una huella oculta queda en un solo punto: ya no estorba.
        if ((b.minX < b.maxX || b.minZ < b.maxZ) && overlaps(b, corridor)) obstacles.push(b);
      }
    }
    // #263: include the hanging cabin (5.2 m), sway and its rotated footprint.
    const clearance = (p: THREE.Vector3, q: THREE.Vector3) => {
      const b: Bounds = { minX: Math.min(p.x, q.x) - 3, maxX: Math.max(p.x, q.x) + 3,
        minZ: Math.min(p.z, q.z) - 3, maxZ: Math.max(p.z, q.z) + 3, top: 0 };
      return obstacles.reduce((top, o) => overlaps(b, o) ? Math.max(top, o.top + 7) : top, -Infinity);
    };
    const makeCable = (side: number) => {
      const points: THREE.Vector3[] = [];
      for (let s = 0; s < supports.length - 1; s++) {
        const p = supports[s], q = supports[s + 1], length = Math.hypot(q.x - p.x, q.z - p.z);
        if (length < 10) throw new Error('Apoyos demasiado próximos');
        const count = Math.ceil(length / 2);
        for (let i = s ? 1 : 0; i <= count; i++) {
          const t = i / count;
          points.push(p.clone().lerp(q, t).addScaledVector(normal, side * CABLE_HALF_GAUGE_M)
            .setY(catenaryY(t, length, p.y, q.y, length * 5)));
        }
      }
      return points;
    };
    const cables: [THREE.Vector3[], THREE.Vector3[]] = [makeCable(-1), makeCable(1)];
    const safe = cables.every(points => points.slice(1).every((q, i) =>
      Math.min(points[i].y, q.y) >= clearance(points[i], q)));
    if (!safe) throw new Error('No hay gálibo seguro con las cotas publicadas de las estaciones');
    const material = (color: string) => {
      const m = new T.MeshLambertMaterial({ color }); materials.add(m); return m;
    };
    const stone = material('#C98B78'), roof = material('#9A3412'), steel = material('#8A9096');
    const wood = material('#B07A43'), smoke = material('#4A5157'), shed = material('#3F7F61');
    const cableMat = material('#1C1917'), windowMat = material('#3F2A1E');
    const materials3d: CableCarMaterials = { stone, roof, steel, wood, smoke, shed, window: windowMat };
    const own = (geometry: THREE.BufferGeometry) => { geometries.add(geometry); };
    supports.slice(1, -1).forEach((p, i) => {
      const mast = new T.Group(); mast.name = `mast-${data.towers[i].id}`; mast.position.copy(p);
      mast.rotation.y = Math.atan2(direction.x, direction.z); group.add(mast);
      const kit = new PieceKit(T);
      addMast(kit, materials3d, p.y - height(p.x, p.z) + 1);
      kit.merge(mast, own);
    });
    const batch = (segments: Array<[THREE.Vector3, THREE.Vector3]>, radius: number, mat: THREE.Material) => {
      const geometry = new T.CylinderGeometry(radius, radius, 1, 6); geometries.add(geometry);
      const mesh = new T.InstancedMesh(geometry, mat, segments.length); instances.push(mesh);
      const dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0);
      segments.forEach(([p, q], i) => {
        const d = q.clone().sub(p);
        dummy.position.copy(p).add(q).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(up, d.clone().normalize()); dummy.scale.set(1, d.length(), 1);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); group.add(mesh);
    };
    batch(cables.flatMap(points => points.slice(1).map((q, i): [THREE.Vector3, THREE.Vector3] => [points[i], q])), 0.4, cableMat);
    stations.forEach((station, i) => {
      const g = new T.Group(); g.position.copy(station.position);
      g.rotation.y = Math.atan2(direction.x, direction.z) + (i ? Math.PI : 0); group.add(g); stationGroups.push(g);
      // Basamento hasta la ladera: el piso conserva su cota aunque el DEM esté más abajo.
      const groundY = Math.min(...[-25, 25].flatMap(x => [-20, 10].map(z => {
        const wx = station.position.x + x * Math.cos(g.rotation.y) + z * Math.sin(g.rotation.y);
        const wz = station.position.z - x * Math.sin(g.rotation.y) + z * Math.cos(g.rotation.y);
        return height(wx, wz);
      })));
      const foundation = Math.max(2, station.position.y - groundY + 1);
      const kit = new PieceKit(T);
      addStation(kit, materials3d, foundation, i === 1);
      kit.merge(g, own);
    });
    const anchors = [start.clone().add(new T.Vector3(0, 26, 0)), end.clone().add(new T.Vector3(0, 26, 0)),
      cables[0][Math.floor(cables[0].length / 2)].clone().add(new T.Vector3(0, 25, 0))];
    anchors.forEach(p => {
      const el = document.createElement('button');
      el.type = 'button';
      Object.assign(el.style, { background: '#F5EFE6', color: '#292524', border: '1px solid #C98B78',
        borderRadius: '3px', padding: '4px 8px', font: '600 12px sans-serif', whiteSpace: 'nowrap',
        pointerEvents: 'auto', cursor: 'pointer' });
      el.addEventListener('click', event => { event.stopPropagation(); selectHandler?.(); });
      const label = new CSS2DObject(el); label.position.copy(p); group.add(label); labels.push(label);
    });
    const setLanguage = (language: Language) => {
      const t = TRANSLATIONS[language];
      [t.cableCarGrillo, t.cableCarBufa, t.cableCarLine.replace('{length}', String(data.line.lengthM))]
        .forEach((text, i) => { labels[i].element.textContent = text; });
    };
    // De noche (pedido del dueño): estaciones bañadas de luz cálida, focos a lo largo del cable y
    // balizas rojas en los mástiles, para que la línea se lea sobre la ciudad oscura. PROTO: ilustrativo.
    const lampMat = new T.MeshBasicMaterial({ color: '#FFD08A' }); materials.add(lampMat);
    const beaconMat = new T.MeshBasicMaterial({ color: '#FF4D2E' }); materials.add(beaconMat);
    const lampGeometry = new T.SphereGeometry(2.4, 6, 4); geometries.add(lampGeometry);
    const lampPoints = cables.flatMap(points => points.filter((_, i) => i % 2 === 1));
    const beaconPoints = supports.slice(1, -1).map(p => p.clone().add(new T.Vector3(0, 4.5, 0)));
    const lamps = new T.Group(); group.add(lamps);
    for (const [points, mat, scale] of [[lampPoints, lampMat, 1], [beaconPoints, beaconMat, 1.6]] as const) {
      if (!points.length) continue;
      const mesh = new T.InstancedMesh(lampGeometry, mat, points.length); instances.push(mesh);
      const dummy = new T.Object3D();
      points.forEach((p, i) => { dummy.position.copy(p); dummy.scale.setScalar(scale); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); lamps.add(mesh);
    }
    const stationLights = stations.map(station => {
      const light = new T.PointLight('#FFC27A', 0, 140, 1.4); light.visible = false;
      light.position.copy(station.position).add(new T.Vector3(0, 20, 0)); group.add(light); lights.push(light); return light;
    });
    const setTimeOfDay = (time: SceneTimeOfDay) => {
      const night = time === 'night', dusk = time === 'dusk';
      windowMat.emissive.set(night ? '#FFD08A' : dusk ? '#9B612E' : '#000000');
      windowMat.emissiveIntensity = night ? 1.5 : 0.5;
      stone.emissive.set(night ? '#7A3E26' : dusk ? '#3A1E12' : '#000000');
      roof.emissive.set(night ? '#5A1A08' : '#000000');
      cableMat.emissive.set(night ? '#6B4A2A' : '#000000');
      lamps.visible = night || dusk;
      // Apagada = fuera de la escena: three.js mete cada luz visible en el shader de todo lo que
      // tiene iluminación, aunque su intensidad sea 0 (rendimiento: de día no cuestan nada).
      stationLights.forEach(light => { light.intensity = night ? 900 : dusk ? 250 : 0; light.visible = light.intensity > 0; });
    };
    const onRay = new T.Vector3(), onSegment = new T.Vector3(), screen = new T.Vector3();
    const pick: CableCarLayer['pick'] = (ray, camera, pointer, size) => {
      if (disposed) return false;
      if (ray.intersectObjects(stationGroups, true).length) return true;
      for (const points of cables) {
        for (let i = 1; i < points.length; i++) {
          ray.ray.distanceSqToSegment(points[i - 1], points[i], onRay, onSegment);
          screen.copy(onSegment).project(camera);
          if (screen.z > 1) continue;
          const dx = (screen.x - pointer.x) * size.width / 2, dy = (screen.y - pointer.y) * size.height / 2;
          if (dx * dx + dy * dy <= CABLE_PICK_PX * CABLE_PICK_PX) return true;
        }
      }
      return false;
    };
    const onSelect = (handler: (() => void) | null) => { selectHandler = handler; };
    const setLabelsVisible = (visible: boolean) => { labels.forEach(label => { label.visible = visible; }); };
    setLanguage('es'); setTimeOfDay('day'); options.scene.add(group);
    return { cables, stations, cabinConfig: parseCabinConfig(data), setLanguage, setTimeOfDay, pick, onSelect, setLabelsVisible, dispose };
  } catch (error) { dispose(); throw error; }
}

/** Capa opcional: carga después del primer frame, valida antes de publicar y libera todo al abortar. */
export async function loadCableCar(options: Options, signal: AbortSignal): Promise<CableCarLayer | null> {
  await new Promise<void>(resolve => window.setTimeout(resolve, 0));
  if (signal.aborted) return null;
  try {
    const response = await fetch('/data/teleferico.json', { signal });
    if (!response.ok) throw new Error(`Teleférico: HTTP ${response.status}`);
    const data = parseCableCarFile(await response.json() as unknown);
    if (signal.aborted) return null;
    const layer = build(options, data);
    signal.addEventListener('abort', () => layer.dispose(), { once: true });
    return layer;
  } catch (error) {
    if (!signal.aborted) console.warn('[cableCar] Sin teleférico; se conserva la ciudad actual.', error);
    return null;
  }
}
