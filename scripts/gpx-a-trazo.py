#!/usr/bin/env python3
"""Convierte un recorrido de PlataBús grabado con GPS (GPX) en el trazo de la app (#474).

Uso:
    python3 scripts/gpx-a-trazo.py grabaciones/TR1_S1_2027-01-05.gpx [más archivos…]

Nombre del archivo: CLAVE_SENTIDO_AAAA-MM-DD.gpx (p. ej. AL06_S2_2027-01-08.gpx). La clave tiene que ser
una de las 27 de Seduvot y el sentido S1 (ida) o S2 (vuelta). Los puntos con nombre (waypoints) se
toman como paradas.

Privacidad: no se guarda la hora, la altura ni el nombre del aparato. Si hay paradas marcadas, se
recorta todo lo que esté a más de 150 m antes de la primera o después de la última; si no hay, se
recortan 300 m de cada punta. Aun así, la grabación debe empezar ya arriba del camión.

Escribe src/data/platabusGrabados.ts. Con eso la ruta pasa a «Grabado en campo» con la fecha. Si
algo no cuadra (clave, sentido, fecha, pocos puntos, saltos de GPS) no escribe nada y dice por qué.
Solo usa la biblioteca estándar de Python.
"""
from __future__ import annotations

import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/data/platabusGrabados.ts"
ROUTES_TS = ROOT / "src/data/platabusRoutes.ts"
NAME = re.compile(r"^(?P<code>(?:TR|AL)\d{1,2})_(?P<sense>S[12])_(?P<day>\d{4}-\d{2}-\d{2})(?:_[\w-]+)?\.gpx$", re.I)
ZONE = (-102.75, 22.65, -102.35, 22.90)  # Zacatecas y Guadalupe con margen [oeste, sur, este, norte]
STEP_M = 25
MAX_JUMP_M = 800
TRIM_WITH_STOPS_M = 150
TRIM_NO_STOPS_M = 300


def dist(a, b) -> float:
    return math.hypot((a[1] - b[1]) * 111_320, (a[0] - b[0]) * 111_320 * math.cos(math.radians((a[1] + b[1]) / 2)))


def known_codes() -> set[str]:
    return set(re.findall(r"code: '((?:TR|AL)\d+)'", ROUTES_TS.read_text(encoding="utf-8")))


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def read_gpx(path: Path):
    root = ET.parse(path).getroot()
    track, stops = [], []
    for el in root.iter():
        kind = local(el.tag)
        if kind in ("trkpt", "rtept"):
            track.append((float(el.get("lon")), float(el.get("lat"))))
        elif kind == "wpt":
            name = next((c.text for c in el if local(c.tag) == "name" and c.text), "Parada")
            stops.append((name.strip()[:60], float(el.get("lon")), float(el.get("lat"))))
    return track, stops


def nearest(track, p) -> int:
    return min(range(len(track)), key=lambda i: dist(track[i], p))


def trim(track, stops):
    if stops:
        first = nearest(track, stops[0][1:])
        last = nearest(track, stops[-1][1:])
        if first > last:
            first, last = last, first
        cut_m = TRIM_WITH_STOPS_M
    else:
        first, last, cut_m = 0, len(track) - 1, -TRIM_NO_STOPS_M
    # Con paradas: deja hasta 150 m fuera de ellas. Sin paradas: quita 300 m de cada punta.
    i, acc = first, 0.0
    if cut_m > 0:
        while i > 0 and acc + dist(track[i - 1], track[i]) <= cut_m:
            acc += dist(track[i - 1], track[i])
            i -= 1
    else:
        while i < last and acc < -cut_m:
            acc += dist(track[i], track[i + 1])
            i += 1
    j, acc = last, 0.0
    if cut_m > 0:
        while j < len(track) - 1 and acc + dist(track[j], track[j + 1]) <= cut_m:
            acc += dist(track[j], track[j + 1])
            j += 1
    else:
        while j > i and acc < -cut_m:
            acc += dist(track[j - 1], track[j])
            j -= 1
    return track[i : j + 1]


def clean(track):
    out = []
    for p in track:
        if not (ZONE[0] <= p[0] <= ZONE[2] and ZONE[1] <= p[1] <= ZONE[3]):
            continue
        if out and dist(out[-1], p) > MAX_JUMP_M:
            continue  # salto de GPS
        if not out or dist(out[-1], p) >= STEP_M:
            out.append(p)
    return out


def convert(path: Path, codes: set[str]):
    m = NAME.match(path.name)
    if not m:
        raise ValueError("el nombre debe ser CLAVE_SENTIDO_AAAA-MM-DD.gpx, p. ej. TR1_S1_2027-01-05.gpx")
    code, sense, day = m["code"].upper(), m["sense"].upper(), m["day"]
    if code not in codes:
        raise ValueError(f"{code} no es una clave de Seduvot")
    if date.fromisoformat(day) > date.today():
        raise ValueError(f"la fecha {day} es futura")
    track, stops = read_gpx(path)
    if len(track) < 10:
        raise ValueError("el archivo casi no trae puntos del recorrido")
    pts = clean(trim(track, stops))
    length = sum(dist(a, b) for a, b in zip(pts, pts[1:]))
    if len(pts) < 20 or length < 500:
        raise ValueError(f"quedó muy corto ({round(length)} m): ¿se grabó el recorrido completo?")
    stops = [s for s in stops if ZONE[0] <= s[1] <= ZONE[2] and ZONE[1] <= s[2] <= ZONE[3]]
    return code, sense, {
        "p": [[round(x, 5), round(y, 5)] for x, y in pts],
        "stops": [{"name": n, "lat": round(y, 5), "lng": round(x, 5)} for n, x, y in stops],
        "recordedOn": day,
    }, round(length)


def load() -> dict:
    text = OUT.read_text(encoding="utf-8")
    body = text.split("// GRABADOS:INICIO", 1)[1].split("// GRABADOS:FIN", 1)[0]
    return json.loads(body)


def save(data: dict) -> None:
    text = OUT.read_text(encoding="utf-8")
    head, rest = text.split("// GRABADOS:INICIO", 1)
    tail = rest.split("// GRABADOS:FIN", 1)[1]
    body = json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True)
    OUT.write_text(f"{head}// GRABADOS:INICIO\n{body}\n// GRABADOS:FIN{tail}", encoding="utf-8")


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 2
    codes, data, done = known_codes(), load(), []
    for arg in argv:
        path = Path(arg)
        try:
            code, sense, entry, length = convert(path, codes)
        except (ValueError, ET.ParseError, OSError) as error:
            print(f"[gpx-a-trazo] {path.name}: {error}. No se escribió nada.", file=sys.stderr)
            return 1
        data.setdefault(code, {})[sense] = entry
        done.append(f"{code} {sense}: {length} m, {len(entry['stops'])} paradas, grabado el {entry['recordedOn']}")
    save(data)
    print("[gpx-a-trazo] " + "; ".join(done))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
