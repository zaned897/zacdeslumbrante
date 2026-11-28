/**
 * Ruta a pie por las calles del centro (#168). Arma un grafo con `public/data/centro-calles.json`
 * (Overture/OSM) y busca el camino más corto entre paradas consecutivas. Sin DOM ni imports de
 * valores, para probarlo con `node scripts/test-street-route.mjs`.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/** Lo que se usa de centro-calles.json: cada vía es una línea de [lng, lat]. */
export interface RoadsFile {
  roads: Array<{ c: string; p: Array<[number, number]> }>;
}

export interface StreetGraph {
  nodes: LatLng[];
  /** Por nodo: [vecino, metros]. */
  adj: Array<Array<[number, number]>>;
}

/** Más lejos que esto de una calle, la parada se une con línea recta. */
export const MAX_SNAP_M = 150;

const M_PER_DEG_LAT = 111320;

export function distanceM(a: LatLng, b: LatLng): number {
  const mLng = M_PER_DEG_LAT * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot((a.lat - b.lat) * M_PER_DEG_LAT, (a.lng - b.lng) * mLng);
}

/** Une los vértices que coinciden (cruces) por su coordenada redondeada a ~1 m. */
export function buildStreetGraph(file: RoadsFile): StreetGraph {
  const nodes: LatLng[] = [];
  const adj: Array<Array<[number, number]>> = [];
  const index = new Map<string, number>();
  const nodeAt = ([lng, lat]: [number, number]): number => {
    const key = `${lng.toFixed(5)},${lat.toFixed(5)}`;
    let i = index.get(key);
    if (i === undefined) {
      i = nodes.length;
      index.set(key, i);
      nodes.push({ lat, lng });
      adj.push([]);
    }
    return i;
  };
  for (const road of file.roads) {
    for (let k = 1; k < road.p.length; k++) {
      const a = nodeAt(road.p[k - 1]);
      const b = nodeAt(road.p[k]);
      if (a === b) continue;
      const m = distanceM(nodes[a], nodes[b]);
      adj[a].push([b, m]);
      adj[b].push([a, m]);
    }
  }
  return { nodes, adj };
}

export function nearestNode(graph: StreetGraph, at: LatLng): { node: number; meters: number } | null {
  let best: { node: number; meters: number } | null = null;
  graph.nodes.forEach((n, i) => {
    const meters = distanceM(n, at);
    if (!best || meters < best.meters) best = { node: i, meters };
  });
  return best;
}

/** Dijkstra con montículo binario; null si no hay camino. */
export function shortestPath(graph: StreetGraph, from: number, to: number): number[] | null {
  if (from === to) return [from];
  const dist = new Float64Array(graph.nodes.length).fill(Infinity);
  const prev = new Int32Array(graph.nodes.length).fill(-1);
  const heap: Array<[number, number]> = [];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop() as [number, number];
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  dist[from] = 0;
  push([0, from]);
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (u === to) break;
    for (const [v, w] of graph.adj[u]) {
      const nd = d + w;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        push([nd, v]);
      }
    }
  }
  if (dist[to] === Infinity) return null;
  const path: number[] = [];
  for (let at = to; at !== -1; at = prev[at]) path.push(at);
  return path.reverse();
}

/**
 * Línea que pasa por las paradas en orden siguiendo las calles. Si una parada queda lejos de toda
 * calle o no hay camino entre dos, ese tramo va en línea recta (no se inventa una calle).
 */
export function routeThroughStops(graph: StreetGraph | null, stops: LatLng[]): LatLng[] {
  if (stops.length < 2 || !graph || !graph.nodes.length) return stops.slice();
  const snapped = stops.map((s) => {
    const near = nearestNode(graph, s);
    return near && near.meters <= MAX_SNAP_M ? near.node : null;
  });
  const out: LatLng[] = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const a = snapped[i - 1];
    const b = snapped[i];
    const path = a !== null && b !== null ? shortestPath(graph, a, b) : null;
    if (path) out.push(...path.map((n) => graph.nodes[n]));
    out.push(stops[i]);
  }
  return out;
}

let graphPromise: Promise<StreetGraph | null> | null = null;

/** Calles del centro, una sola vez por visita; null si el archivo no carga (la ruta va recta). */
export function loadStreetGraph(url = '/data/centro-calles.json'): Promise<StreetGraph | null> {
  graphPromise ??= fetch(url)
    .then((r) => (r.ok ? (r.json() as Promise<RoadsFile>) : null))
    .then((file) => (file && Array.isArray(file.roads) ? buildStreetGraph(file) : null))
    .catch(() => null);
  return graphPromise;
}
