import type * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Piezas del teleférico (#262) copiadas a ojo de las fotos de POMA y del reportaje de
 * remontees-mecaniques.net (ligas en public/data/teleferico.json): estación abierta con dos lomos de
 * madera y vidrio ahumado, y un mástil de tubo pegado a cada estación. PROTO: medidas ilustrativas,
 * más grandes que las reales para que se lean desde lejos.
 */
export const CABLE_HALF_GAUGE_M = 7;
/** Altura del cable sobre el piso de la estación: el piso de la cabina queda al nivel del andén. */
export const STATION_RAIL_M = 7;

export interface CableCarMaterials {
  stone: THREE.Material;
  roof: THREE.Material;
  steel: THREE.Material;
  wood: THREE.Material;
  smoke: THREE.Material;
  shed: THREE.Material;
  window: THREE.Material;
}
type Triple = [number, number, number];
type Axis = 'x' | 'y' | 'z';

/** Junta cajas y tubos por material: una malla (un draw call) por material en cada grupo. */
export class PieceKit {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private readonly T: typeof THREE;

  constructor(T: typeof THREE) { this.T = T; }

  box(size: Triple, at: Triple, material: THREE.Material): void {
    this.add(new this.T.BoxGeometry(...size).translate(...at), material);
  }

  /** Cilindro a lo largo de `axis`; `top` y `bottom` son los radios de sus dos extremos. */
  tube(top: number, bottom: number, length: number, at: Triple, axis: Axis, material: THREE.Material): void {
    const tube = new this.T.CylinderGeometry(top, bottom, length, 12);
    if (axis === 'x') tube.rotateZ(Math.PI / 2);
    if (axis === 'z') tube.rotateX(Math.PI / 2);
    this.add(tube.translate(...at), material);
  }

  merge(parent: THREE.Object3D, own: (geometry: THREE.BufferGeometry) => void): void {
    for (const [material, list] of this.parts) {
      const geometry = mergeGeometries(list);
      list.forEach(g => g.dispose());
      if (!geometry) throw new Error('Teleférico: no se pudieron unir las piezas de la maqueta');
      own(geometry);
      parent.add(new this.T.Mesh(geometry, material));
    }
    this.parts.clear();
  }

  private add(geometry: THREE.BufferGeometry, material: THREE.Material): void {
    const list = this.parts.get(material) ?? [];
    list.push(geometry);
    this.parts.set(material, list);
  }
}

/** Estación con el piso en y = 0 y la boca hacia +z. `foundationM`: del piso a la parte más baja de la ladera. */
export function addStation(kit: PieceKit, m: CableCarMaterials, foundationM: number, upper: boolean): void {
  const rail = STATION_RAIL_M, gauge = CABLE_HALF_GAUGE_M;
  kit.box([30, foundationM, 30], [0, -foundationM / 2, -5], m.stone);
  // Un lomo sobre cada ramal: faja de madera y cubierta curva de vidrio ahumado.
  for (const x of [-gauge, gauge]) {
    kit.box([5, 2.2, 26], [x, rail + 1.7, -3], m.wood);
    kit.tube(2.5, 2.5, 26, [x, rail + 2.8, -3], 'z', m.smoke);
  }
  // Entre los lomos queda a la vista la maquinaria, con la polea que da vuelta al cable.
  kit.box([2 * gauge - 5, 0.8, 24], [0, rail + 1.6, -3], m.steel);
  kit.tube(gauge - 0.6, gauge - 0.6, 0.5, [0, rail + 0.5, 0], 'y', m.steel);
  // Columnas al centro: las cabinas pasan por fuera.
  for (const z of [-12, 6]) {
    kit.tube(0.8, 0.8, rail + 1.2, [0, (rail + 1.2) / 2, z], 'y', m.steel);
    kit.box([2 * gauge + 3, 0.7, 1], [0, rail + 0.9, z], m.steel);
  }
  if (!upper) return;
  // En La Bufa, a un lado, el edificio de cantera del teleférico de 1979 (hoy taquilla) y, atrás, el
  // cobertizo verde donde se guardan las cabinas.
  kit.box([10, foundationM + 6, 16], [20, (6 - foundationM) / 2, -4], m.stone);
  kit.box([9, 0.5, 15], [20, 6.2, -4], m.roof);
  for (const z of [-8, -4, 0]) kit.box([0.3, 2, 2], [25.1, 3, z], m.window);
  kit.box([20, 0.6, 9], [0, rail - 1, -20], m.shed);
}

/**
 * Mástil con el centro del cable en y = 0: un tubo, el cabezal con sus trenes de poleas y el marco de
 * servicio. En la línea real hay dos y los dos van pegados a su estación; nada se apoya en la ciudad.
 */
export function addMast(kit: PieceKit, m: CableCarMaterials, heightM: number): void {
  const gauge = CABLE_HALF_GAUGE_M;
  kit.tube(0.8, 1.2, heightM - 1, [0, -(heightM + 1) / 2, 0], 'y', m.steel);
  kit.box([2 * gauge, 1, 1.4], [0, -1.1, 0], m.steel);
  for (const x of [-gauge, gauge]) {
    kit.box([0.5, 0.7, 9], [x, -1.1, 0], m.steel);
    for (const z of [-3.75, -2.25, -0.75, 0.75, 2.25, 3.75]) kit.tube(0.6, 0.6, 0.5, [x, -0.7, z], 'x', m.steel);
  }
  for (const x of [-2.5, 2.5]) kit.box([0.5, 4, 0.5], [x, 1.4, 0], m.steel);
  kit.box([2 * gauge - 2, 0.5, 0.5], [0, 3.4, 0], m.steel);
}
