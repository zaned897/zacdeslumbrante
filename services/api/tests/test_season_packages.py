import json
import re
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.models.common import ZACATECAS
from app.models.season_packages import SeasonPackage
from app.services.season_packages import (
    FOLDER,
    SCHEMA_FILE,
    active_package,
    check_no_ties,
    packages,
    read_packages,
)

ROOT = Path(__file__).resolve().parents[3]
SEASONS_TS = ROOT / "src" / "data" / "seasons.ts"
PLACES = json.loads((FOLDER.parent / "places.json").read_text(encoding="utf-8"))["places"]
ALUMBRADO = ROOT / "public" / "data" / "centro-alumbrado.json"
STREETS = json.loads(ALUMBRADO.read_text(encoding="utf-8"))["names"]
SEASON_BLOCK = re.compile(r"\{\s*(?://[^\n]*\n\s*)?id: '([a-z]+)',(.*?)\n  \},", re.S)
EFFECT_FLAGS = {"petals": "petalos", "fireworks": "cohetes", "papelPicado": "papelPicado"}


def _flag(body: str, name: str) -> bool:
    match = re.search(rf"\b{name}: (true|false)", body)
    return bool(match and match[1] == "true")


def _seasons_ts() -> dict[str, str]:
    text = SEASONS_TS.read_text(encoding="utf-8")
    return {m[0]: m[1] for m in SEASON_BLOCK.findall(text.split("export const SEASONS")[1])}


def _by_season() -> dict[str, SeasonPackage]:
    return {p.season_id: p for p in packages()}


def _at(text: str) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=ZACATECAS)


# criterio de #211: las siete temporadas actuales caben en el formato sin perder nada


def test_the_seven_seasons_of_seasons_ts_have_a_package() -> None:
    seasons = _seasons_ts()
    assert len(seasons) == 7
    assert set(seasons) == set(_by_season())


@pytest.mark.parametrize("season_id", sorted(set(_seasons_ts()) - {"navidad"}))
def test_each_package_keeps_what_seasons_ts_says(season_id: str) -> None:
    body = _seasons_ts()[season_id]
    package = _by_season()[season_id]
    accent = re.search(r"accent: '(#[0-9A-Fa-f]{6})'", body)
    assert accent and package.accent == accent[1]
    month_day = re.search(r"startsOn: \[(\d+), (\d+)\],\s*endsOn: \[(\d+), (\d+)\]", body)
    assert month_day, season_id
    m1, d1, m2, d2 = map(int, month_day.groups())
    assert (package.starts.month, package.starts.day) == (m1, d1)
    assert (package.ends.month, package.ends.day) == (m2, d2)
    assert package.legendary_drops == _flag(body, "legendaryDrops")
    assert package.sky.force_night == _flag(body, "night")
    assert package.provisional == _flag(body, "provisional")
    effects = {e.type for e in package.effects}
    for flag, effect in EFFECT_FLAGS.items():
        assert (effect in effects) == _flag(body, flag), f"{season_id}: {effect}"
    assert ("carrera" in effects) == _flag(body, "race")
    # La lluvia no es bandera: Map3DView la prende con `season.id === 'lluvias'`.
    assert ("lluvia" in effects) == (season_id == "lluvias")


def test_the_order_of_seasons_ts_is_the_priority() -> None:
    """Las fiestas ganan a las temporadas base; la carrera, a todo."""
    order = list(_seasons_ts())
    priorities = [_by_season()[s].priority for s in order]
    assert priorities == sorted(priorities)


# navidad-2026: decisiones del dueño (18 y 19 dic 2026)


def test_christmas_2026_is_ornaments_and_snow() -> None:
    navidad = _by_season()["navidad"]
    assert navidad.id == "navidad-2026"
    assert navidad.pieces
    assert navidad.activities == [] and navidad.rewards == []
    # Nieve solo sobre las piezas (pedido del dueño, 27 dic): es el único efecto de Navidad.
    assert [e.type for e in navidad.effects] == ["nieve"]
    assert navidad.sky.force_night is False
    assert navidad.style and navidad.style.id == "cantera-y-oro"


def test_christmas_lights_go_off_at_midnight_of_january_7_in_zacatecas() -> None:
    navidad = _by_season()["navidad"]
    off = _at("2027-01-07T00:00:00")
    assert navidad.lights_off == off
    assert navidad.is_on(off - timedelta(seconds=1))
    assert not navidad.is_on(off)
    # 06:00 UTC es la medianoche de Zacatecas: un reloj en UTC no la adelanta.
    assert not navidad.is_on(datetime.fromisoformat("2027-01-07T06:00:00+00:00"))
    assert navidad.is_on(datetime.fromisoformat("2027-01-07T05:59:59+00:00"))
    assert navidad.is_on(_at("2026-12-01T00:00:00"))
    assert not navidad.is_on(_at("2026-11-30T23:59:59"))


def test_active_package_on_christmas_and_after() -> None:
    christmas = active_package(_at("2026-12-19T18:00:00"))
    assert christmas is not None and christmas.id == "navidad-2026"
    assert active_package(_at("2027-01-07T00:00:00")) is None
    race = active_package(_at("2026-10-22T12:00:00"))
    assert race is not None and race.id == "panamericana-2026"


def test_verified_pieces_cite_their_source_and_the_rest_say_what_is_missing() -> None:
    for piece in _by_season()["navidad"].pieces:
        assert piece.mock is True
        assert piece.source.url, piece.id
        if not piece.verified:
            assert piece.pending, piece.id


def test_pieces_point_to_known_places_and_streets() -> None:
    place_ids = {p["id"] for p in PLACES}
    for package in packages():
        for piece in package.pieces:
            dumped = piece.model_dump(by_alias=True)
            for key in ("at", "toward", "building"):
                anchor = dumped.get(key)
                if anchor and anchor["placeId"]:
                    assert anchor["placeId"] in place_ids, f"{piece.id}: {anchor['placeId']}"
            for street in [dumped.get("street")] + list(dumped.get("streets") or []):
                if street:
                    assert street in STREETS, f"{piece.id}: {street}"


# el formato


def test_schema_json_is_generated_from_the_models() -> None:
    expected = SeasonPackage.model_json_schema(by_alias=True)
    assert json.loads(SCHEMA_FILE.read_text(encoding="utf-8")) == expected, (
        "regenera app/fixtures/temporadas/schema.json (ver docs/TEMPORADAS.md)"
    )


def _navidad_raw() -> dict:
    return json.loads((FOLDER / "navidad-2026.json").read_text(encoding="utf-8"))


def test_unknown_piece_type_is_rejected() -> None:
    raw = _navidad_raw()
    raw["pieces"][0]["type"] = "nieve"
    with pytest.raises(ValidationError):
        SeasonPackage.model_validate(raw)


def test_unverified_piece_without_pending_is_rejected() -> None:
    raw = _navidad_raw()
    raw["pieces"][-1].pop("pending")
    with pytest.raises(ValidationError, match="pending"):
        SeasonPackage.model_validate(raw)


def test_anchor_takes_one_place_or_one_point_inside_the_terrain() -> None:
    raw = _navidad_raw()
    raw["pieces"][0]["at"] = {"placeId": "plaza-armas", "point": {"lat": 22.776, "lng": -102.572}}
    with pytest.raises(ValidationError, match="uno solo"):
        SeasonPackage.model_validate(raw)
    raw["pieces"][0]["at"] = {"point": {"lat": 19.43, "lng": -99.13}}
    with pytest.raises(ValidationError, match="fuera del terreno"):
        SeasonPackage.model_validate(raw)


def test_id_matches_season_and_year() -> None:
    raw = _navidad_raw()
    raw["id"] = "navidad-2027"
    with pytest.raises(ValidationError, match="seasonId"):
        SeasonPackage.model_validate(raw)


def test_two_overlapping_packages_need_different_priorities() -> None:
    navidad = _by_season()["navidad"]
    copy = navidad.model_copy(update={"id": "posadas-2026", "season_id": "posadas"})
    with pytest.raises(ValueError, match="misma prioridad"):
        check_no_ties([navidad, copy])
    check_no_ties([navidad, copy.model_copy(update={"priority": 5})])


def test_file_name_is_the_package_id(tmp_path: Path) -> None:
    (tmp_path / "navidad-2027.json").write_text(json.dumps(_navidad_raw()), encoding="utf-8")
    with pytest.raises(ValueError, match="el id del paquete"):
        read_packages(tmp_path)
