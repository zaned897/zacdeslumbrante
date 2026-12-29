#!/usr/bin/env python3
"""Trazos aproximados de PlataBús (#474), inferidos: no copiados de ningún mapa.

Seduvot no publica sus trazos con licencia y platabus.live es de un particular, así que no se
toma geometría de ninguno de los dos. Para cada ruta con calles publicadas en notas de prensa se
une su recorrido por la red de calles de OpenStreetMap (vía Overture Maps, ODbL), prefiriendo
las vialidades que nombra la nota. El resultado es aproximado y así se muestra en la app.

Uso (sin instalar nada en el proyecto):
    uv run --with pyarrow --with shapely python scripts/gen-platabus-trazos.py

Salida: src/data/platabusTrazos.ts (módulo generado, no editar a mano). Un error no reemplaza el archivo anterior.
"""
from __future__ import annotations

import heapq
import json
import math
import unicodedata
from datetime import date
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
from shapely import wkb
from shapely.geometry import LineString, MultiLineString

RELEASE = "2026-12-16.0"
BOX = (-102.66, 22.70, -102.45, 22.83)  # Zacatecas y Guadalupe [oeste, sur, este, norte]
OUT = Path(__file__).resolve().parent.parent / "src/data/platabusTrazos.ts"
ROADS_SOURCE = f"Overture Maps Foundation, release {RELEASE} (transportation/segment, road): OpenStreetMap"
ROADS_LICENSE = "ODbL 1.0 (© colaboradores de OpenStreetMap)"
SKIP = {"footway", "steps", "path", "cycleway", "pedestrian", "track", "bridleway", "sidewalk", "crosswalk"}
COST = {"motorway": 0.7, "trunk": 0.7, "primary": 0.8, "secondary": 0.9, "tertiary": 1.0, "unclassified": 1.2,
        "residential": 1.6, "living_street": 2.5, "service": 3.0}
CORRIDOR_BONUS = 0.15
M = 111_320

# Cada ruta: puntos por los que pasa según la nota (en orden), vialidades que nombra y fuentes.
ROUTES = {
    "TR1": {
        "confidence": "media",
        # Puntos de la lista que dan las dos notas, en su orden: Terminal 1 junto al Hospital General,
        # Campus UAZ Siglo XXI, Tecnológico Regional (el Instituto Tecnológico de Zacatecas: el orden lo
        # pone antes de la Presidencia de Zacatecas), Presidencia Municipal (de Zacatecas, por el mismo
        # orden), Plaza Bicentenario y Terminal 2 sobre la Calzada Siglo XXI en Guadalupe. Campus y Tec
        # quedan al poniente de la Terminal 1, así que el trazo va y vuelve por ese tramo.
        # Fuera como punto de paso: el COBAEZ (la nota no dice qué plantel y ninguno cae en su lugar de
        # la lista), la Soriana y el Centro de Salud (hay varios; el trazo ya pasa junto a uno).
        "waypoints": [(-102.61875, 22.77792), (-102.64277, 22.77089), (-102.62689, 22.77586), (-102.58734, 22.77415),
                      (-102.57189, 22.76941), (-102.4772, 22.7507)],
        "corridor": ["heroes de chapultepec", "adolfo lopez mateos", "boulevard lopez mateos", "jose lopez portillo",
                     "boulevard lopez portillo", "revolucion mexicana", "calzada siglo xxi"],
        "notes": {
            "es": "Sigue las vialidades que publicó la prensa (Héroes de Chapultepec, Adolfo López Mateos, José López Portillo y Revolución Mexicana) y pasa por los lugares que nombra: Campus UAZ Siglo XXI, Tecnológico, Presidencia de Zacatecas, Plaza Bicentenario, una Soriana y un Centro de Salud. El tramo de ida y vuelta al Campus Siglo XXI es lo menos seguro: lo deducimos del orden de la lista. La nota también nombra el Colegio de Bachilleres sin decir qué plantel, así que no se usó como punto de paso. Los extremos son aproximados.",
            "en": "Follows the roads the press published (Héroes de Chapultepec, Adolfo López Mateos, José López Portillo and Revolución Mexicana) and passes the places it names: UAZ Siglo XXI campus, the Tecnológico, Zacatecas city hall, Plaza Bicentenario, a Soriana and a health centre. The out-and-back stretch to the Siglo XXI campus is the least certain part: we worked it out from the order of the list. The report also names the Colegio de Bachilleres without saying which campus, so it was not used as a waypoint. The ends are approximate.",
        },
        "sources": [
            {"title": "Imagen Zacatecas, ¿qué camión del Platabús debes tomar? (vialidades de la troncal)",
             "url": "https://imagenzac.com.mx/capital/que-camion-del-platabus-debes-tomar-asi-se-dividiran-las-rutas-en-zacatecas-y-guadalupe",
             "published": "2026-11-24"},
            {"title": "Imagen Zacatecas, recorrido de prueba de Terminal 1 a Terminal 2",
             "url": "https://www.imagenzac.com.mx/capital/platabus-realiza-recorrido-de-prueba-de-terminal-1-a-terminal-2-arrancara-el-12-de-diciembre-con-122-unidades-electricas",
             "published": "2026-11-20"},
            {"title": "Zacatecas Online, ubicación de las terminales",
             "url": "https://zacatecasonline.com.mx/encarecera-platabus-traslados-de-usuarios-foraneos-a-partir-de-enero/",
             "published": "2026-12-02"},
        ],
    },
}


def norm(s: str) -> str:
    return unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()


def dist(a, b) -> float:
    return math.hypot((a[1] - b[1]) * M, (a[0] - b[0]) * M * math.cos(math.radians((a[1] + b[1]) / 2)))


def read_roads():
    fs = pafs.S3FileSystem(anonymous=True, region="us-west-2")
    dataset = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme=transportation/type=segment",
                         filesystem=fs, format="parquet")
    w, s, e, n = BOX
    cond = ((pc.field("bbox", "xmin") <= e) & (pc.field("bbox", "xmax") >= w) & (pc.field("bbox", "ymin") <= n)
            & (pc.field("bbox", "ymax") >= s) & (pc.field("subtype") == "road"))
    roads = []
    for row in dataset.to_table(columns=["geometry", "class", "names"], filter=cond).to_pylist():
        cls = row["class"] or ""
        if cls in SKIP:
            continue
        geom = wkb.loads(row["geometry"])
        parts = [geom] if isinstance(geom, LineString) else list(geom.geoms) if isinstance(geom, MultiLineString) else []
        name = ((row.get("names") or {}).get("primary") or "").strip()
        for part in parts:
            roads.append((cls, name, [(round(x, 5), round(y, 5)) for x, y in part.coords]))
    return roads


def route(roads, waypoints, corridor):
    index: dict = {}
    nodes: list = []
    adj: list = []

    def node(p):
        if p not in index:
            index[p] = len(nodes)
            nodes.append(p)
            adj.append([])
        return index[p]

    for cls, name, pts in roads:
        weight = COST.get(cls, 2.0) * (CORRIDOR_BONUS if any(c in norm(name) for c in corridor) else 1.0)
        for a, b in zip(pts, pts[1:]):
            i, j = node(a), node(b)
            if i != j:
                d = dist(nodes[i], nodes[j])
                adj[i].append((j, d * weight))
                adj[j].append((i, d * weight))
    ids = [min(range(len(nodes)), key=lambda i: dist(nodes[i], w)) for w in waypoints]
    path: list = []
    for s, t in zip(ids, ids[1:]):
        best, prev, queue = {s: 0.0}, {}, [(0.0, s)]
        while queue:
            d, u = heapq.heappop(queue)
            if u == t:
                break
            if d > best.get(u, math.inf):
                continue
            for v, c in adj[u]:
                if d + c < best.get(v, math.inf):
                    best[v], prev[v] = d + c, u
                    heapq.heappush(queue, (d + c, v))
        seg = [t]
        while seg[-1] != s:
            seg.append(prev[seg[-1]])
        seg.reverse()
        path += seg if not path else seg[1:]
    pts = [nodes[i] for i in path]
    # Un punto cada 25 m basta para dibujar la línea.
    out = [pts[0]]
    for p in pts[1:-1]:
        if dist(out[-1], p) >= 25:
            out.append(p)
    out.append(pts[-1])
    length = sum(dist(a, b) for a, b in zip(pts, pts[1:]))
    return [[x, y] for x, y in out], round(length)


def main() -> None:
    roads = read_roads()
    if not roads:
        raise SystemExit("Overture no devolvió calles; se conserva el archivo anterior")
    routes = {}
    for code, cfg in ROUTES.items():
        points, length = route(roads, cfg["waypoints"], cfg["corridor"])
        routes[code] = {"confidence": cfg["confidence"], "lengthM": length, "notes": cfg["notes"],
                        "sources": cfg["sources"], "p": points}
    doc = {
        "_mock": False,
        "approximate": True,
        "generated": date.today().isoformat(),
        "method": "Inferido: une los puntos que nombra la prensa por la red de calles, prefiriendo las vialidades citadas. No se copió geometría de Seduvot ni de platabus.live.",
        "roadsSource": ROADS_SOURCE,
        "roadsLicense": ROADS_LICENSE,
        "routes": routes,
    }
    body = json.dumps(doc, ensure_ascii=False, indent=1)
    OUT.write_text(
        "// Generado por scripts/gen-platabus-trazos.py (#474). No editar a mano.\n"
        "// Trazos APROXIMADOS: inferidos de notas de prensa sobre calles de OpenStreetMap (ODbL).\n"
        f"export const PLATABUS_TRAZOS = {body} as const;\n",
        encoding="utf-8",
    )
    print(f"[gen-platabus-trazos] {', '.join(f'{c}: {r['lengthM']} m, {len(r['p'])} puntos' for c, r in routes.items())}")


if __name__ == "__main__":
    main()
