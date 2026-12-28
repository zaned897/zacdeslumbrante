"""Reglas para sellar una parada al llegar (#448).

- Sin código, la ubicación basta: dentro del radio del lugar y con una precisión del GPS no peor que
  ese radio. Si la precisión es peor, no se sella solo: se pide confirmar (`confirm`).
- Con el código correcto del lugar también se sella, aunque no haya ubicación. Uno incorrecto no
  sella; si la ubicación ya alcanzaba, la parada se sella por ubicación y el código se reporta mal.

Radios de docs/design/mecanicas.md: 40 m en el centro, 120 m en lugares grandes y 500 m fuera de la
capital. PROTO: los códigos son de prueba (`visit_codes.json`, `_mock`); no hay códigos impresos.
"""

import hmac
import json
from functools import cache
from pathlib import Path

from app.models.visits import VisitCheck, VisitResult
from app.services.world import catalog_places, distance_m

FIXTURES = Path(__file__).resolve().parent.parent / "fixtures"
RADIUS_CENTRO_M = 40
RADIUS_GRANDE_M = 120
RADIUS_FUERA_M = 500
# La entrada no siempre coincide con la coordenada (mecanicas.md).
LUGARES_GRANDES = {"cerro-de-la-bufa", "acueducto-el-cubo", "mina-el-eden", "teleferico-zacatecas"}
# Más lejos que esto de Plaza de Armas ya es fuera de la capital (La Quemada, Pueblos Mágicos).
FUERA_DE_LA_CAPITAL_M = 3_000


@cache
def _codes() -> dict[str, str]:
    raw = json.loads((FIXTURES / "visit_codes.json").read_text(encoding="utf-8"))
    return {c["placeId"]: _normal(c["code"]) for c in raw["codes"]}


def _normal(code: str) -> str:
    return "".join(code.split()).upper()


def place(place_id: str) -> dict | None:
    return next((p for p in catalog_places() if p["id"] == place_id), None)


def radius_m(p: dict) -> int:
    if p["id"] in LUGARES_GRANDES:
        return RADIUS_GRANDE_M
    plaza = place("plaza-armas")
    if plaza and distance_m(p["lat"], p["lng"], plaza["lat"], plaza["lng"]) > FUERA_DE_LA_CAPITAL_M:
        return RADIUS_FUERA_M
    return RADIUS_CENTRO_M


def check(p: dict, visit: VisitCheck) -> VisitResult:
    radius = radius_m(p)
    near = confirm = False
    meters: int | None = None
    if visit.lat is not None and visit.lng is not None:
        meters = distance_m(visit.lat, visit.lng, p["lat"], p["lng"])
        inside = meters <= radius
        precise = visit.accuracy_m is None or visit.accuracy_m <= radius
        near = inside and precise
        confirm = inside and not precise

    code_status = None
    if visit.code is not None:
        expected = _codes().get(p["id"])
        # Comparación de tiempo constante: el código no se adivina por lo que tarda la respuesta.
        ok = expected is not None and hmac.compare_digest(_normal(visit.code), expected)
        code_status = "correcto" if ok else "incorrecto"

    method = "ubicacion" if near else "codigo" if code_status == "correcto" else None
    return VisitResult(
        place_id=p["id"],
        sealed=method is not None,
        method=method,
        radius_m=radius,
        distance_m=meters,
        # Si ya se selló con el código, no hace falta preguntar.
        confirm=confirm and method is None,
        code=code_status,
    )
