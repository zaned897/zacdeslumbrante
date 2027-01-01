"""POST /visits/check (#448): la parada se sella por ubicación, con un código opcional."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import visits
from app.services.world import catalog_places

client = TestClient(app)
PLACES = {p["id"]: p for p in catalog_places()}
CATEDRAL = PLACES["catedral-zacatecas"]
# ~25 m al norte de la Catedral (dentro de 40 m) y ~110 m al norte (fuera).
CERCA = {"lat": CATEDRAL["lat"] + 0.000225, "lng": CATEDRAL["lng"]}
LEJOS = {"lat": CATEDRAL["lat"] + 0.001, "lng": CATEDRAL["lng"]}


def check(**body: object) -> dict:
    res = client.post("/visits/check", json={"placeId": "catedral-zacatecas", **body})
    assert res.status_code == 200, res.text
    return res.json()


def test_sin_codigo_la_ubicacion_basta() -> None:
    body = check(**CERCA, accuracyM=10)
    assert body["sealed"] is True and body["method"] == "ubicacion"
    assert body["radiusM"] == 40 and body["distanceM"] <= 40
    assert body["code"] is None and body["_mock"] is True


def test_fuera_del_radio_no_se_sella() -> None:
    body = check(**LEJOS)
    assert body["sealed"] is False and body["method"] is None and body["confirm"] is False


def test_gps_impreciso_pide_confirmar() -> None:
    body = check(**CERCA, accuracyM=80)
    assert body["sealed"] is False and body["confirm"] is True


@pytest.mark.parametrize("code", ["CANTERA-01", "cantera-01", " CANTERA-01 "])
def test_codigo_correcto_sella_sin_ubicacion(code: str) -> None:
    body = check(code=code)
    assert body["sealed"] is True and body["method"] == "codigo" and body["code"] == "correcto"
    assert body["distanceM"] is None


def test_codigo_correcto_sella_aunque_este_lejos() -> None:
    body = check(**LEJOS, code="CANTERA-01")
    assert body["sealed"] is True and body["method"] == "codigo"


def test_codigo_incorrecto_no_sella() -> None:
    assert check(code="CANTERA-99")["sealed"] is False
    far = check(**LEJOS, code="NO-ES")
    assert far["sealed"] is False and far["code"] == "incorrecto"
    # El código de otro lugar tampoco sirve.
    assert check(code="PLAZA-02")["sealed"] is False


def test_con_ubicacion_buena_un_codigo_incorrecto_se_reporta() -> None:
    body = check(**CERCA, code="NO-ES")
    assert body["sealed"] is True and body["method"] == "ubicacion" and body["code"] == "incorrecto"


def test_lugar_sin_codigo_solo_por_ubicacion() -> None:
    res = client.post("/visits/check", json={"placeId": "museo-felguerez", "code": "CANTERA-01"})
    assert res.json()["sealed"] is False


def test_radios_de_mecanicas() -> None:
    assert visits.radius_m(PLACES["catedral-zacatecas"]) == 40
    assert visits.radius_m(PLACES["cerro-de-la-bufa"]) == 120
    assert visits.radius_m(PLACES["la-quemada"]) == 500
    assert visits.radius_m(PLACES["jerez-pueblo-magico"]) == 500


@pytest.mark.parametrize(
    "body,status",
    [
        ({"placeId": "no-existe", "code": "X"}, 404),
        ({"placeId": "catedral-zacatecas"}, 422),
        ({"placeId": "catedral-zacatecas", "lat": 22.77}, 422),
        ({"placeId": "catedral-zacatecas", "code": "X", "nombre": "Ana"}, 422),
    ],
)
def test_peticiones_invalidas(body: dict, status: int) -> None:
    assert client.post("/visits/check", json=body).status_code == status


def test_codigos_de_prueba_marcados_y_en_el_catalogo() -> None:
    path = Path(visits.FIXTURES) / "visit_codes.json"
    raw = json.loads(path.read_text("utf-8"))
    assert raw["_mock"] is True
    assert all(c["_mock"] is True and c["placeId"] in PLACES for c in raw["codes"])
