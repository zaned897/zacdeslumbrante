"""El plan del visitante no recomienda datos de prueba como lugares reales (#428).

Cuatro casos: mezclado (el fixture tal cual: puestos inventados y lugares del catálogo), solo de
prueba, solo verificado y servicio sin datos. Sin `PLAN_MOCK_WORLD`, que es lo que ve el visitante.
"""

from collections.abc import Iterator
from dataclasses import replace
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.agent import PlanRequest
from app.services import agent, reports
from app.services.world import published_vendors

client = TestClient(app)
PLAZA = {"lat": 22.77617, "lng": -102.5721}
# Martes 10 de noviembre de 2026, 13:30 en Zacatecas: hay puestos y lugares abiertos.
NOON = "2026-11-10T13:30:00-06:00"
MOCK_IDS = {v.id for v in published_vendors() if v.mock}


@pytest.fixture(autouse=True)
def _visitante(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.delenv("PLAN_MOCK_WORLD", raising=False)
    reports.reset()
    yield
    reports.reset()


def ask(**body: object) -> dict:
    response = client.post("/agent/plan", json={"start": PLAZA, "minutes": 90, "at": NOON, **body})
    assert response.status_code == 200, response.text
    return response.json()


def plan_with(candidates: list[agent.Candidate], monkeypatch: pytest.MonkeyPatch, **body: object):
    monkeypatch.setattr(agent, "_candidates", lambda: candidates)
    request = PlanRequest.model_validate({"start": PLAZA, "minutes": 90, **body})
    return agent.plan(request, datetime.fromisoformat(NOON))


def test_fixture_tiene_puestos_de_prueba() -> None:
    # Si el fixture deja de tener puestos `_mock`, el caso mezclado ya no prueba nada.
    assert MOCK_IDS


def test_mezclado_solo_recomienda_lo_verificado() -> None:
    body = ask(hungry=True)
    stops = body["stops"]
    assert stops, body["notes"]
    assert not {s["placeId"] for s in stops} & MOCK_IDS
    assert all(s["kind"] == "place" and s["source"].startswith("http") for s in stops)
    assert body["emptyReason"] is None


def test_sin_esperas_ni_votos_inventados() -> None:
    body = ask()
    for s in body["stops"]:
        # Ni espera ni afluencia salen del patrón del fixture; solo de un reporte en vivo (#174).
        assert s["waitMin"] is None and s["signal"] is None, s
        assert "visitantes lo recomiendan" not in s["reason"]["es"], s
        assert "suele haber" not in s["reason"]["es"], s


def test_un_reporte_en_vivo_si_se_dice() -> None:
    # Un reporte de visitante (#174) en cada lugar verificado: el plan sí lo usa como «ahora».
    for place in agent.plan_places():
        report = {"placeId": place.id, "kind": "crowd", "value": "media", "at": NOON}
        assert client.post("/reports", json=report).status_code == 201
    # El reporte vale 45 min: la primera parada llega dentro de ese rato.
    first = ask()["stops"][0]
    assert first["signal"] == "live" and first["waitMin"]


def test_solo_de_prueba_no_da_paradas_y_dice_por_que(monkeypatch: pytest.MonkeyPatch) -> None:
    mocks = [v for v in published_vendors() if v.mock]
    # Sin lugares del catálogo, solo quedan los puestos de prueba, y se descartan antes de ordenar.
    monkeypatch.setattr(agent, "published_vendors", lambda: mocks)
    monkeypatch.setattr(agent, "plan_places", lambda: ())
    plan = agent.plan(
        PlanRequest.model_validate({"start": PLAZA, "minutes": 90}), datetime.fromisoformat(NOON)
    )
    assert mocks and plan.stops == []
    assert plan.empty_reason == "sin-verificados"
    assert any("verificadas" in n.es for n in plan.notes)


def test_solo_verificado(monkeypatch: pytest.MonkeyPatch) -> None:
    places = [c for c in agent._candidates() if c.kind == "place"]
    plan = plan_with(places, monkeypatch)
    assert plan.stops and plan.empty_reason is None
    assert {s.place_id for s in plan.stops} <= {c.id for c in places}


def test_servicio_sin_datos(monkeypatch: pytest.MonkeyPatch) -> None:
    plan = plan_with([], monkeypatch)
    assert plan.stops == [] and plan.empty_reason == "sin-verificados"
    # Sin paradas no hay «Te quedan … min libres»: no es un éxito vacío.
    assert not any("libres" in n.es for n in plan.notes)


def test_verificado_que_no_cabe_es_otro_motivo(monkeypatch: pytest.MonkeyPatch) -> None:
    places = [replace(c, stay_min=500) for c in agent._candidates() if c.kind == "place"]
    plan = plan_with(places, monkeypatch)
    assert plan.stops == [] and plan.empty_reason == "no-caben"


def test_evento_de_prueba_no_es_parada() -> None:
    # Los eventos del fixture son `_mock` (#160): ninguno entra como parada para el visitante.
    body = ask(at="2026-12-08T12:00:00-06:00")
    assert all(s["kind"] == "place" for s in body["stops"])
    assert not any(s["reason"]["es"].startswith("Hoy hay") for s in body["stops"])


def test_temporada_de_muestra_no_se_avisa() -> None:
    # Las temporadas del fixture son `_mock`: el aviso «Es temporada de…» no sale.
    body = ask(at="2026-12-20T12:00:00-06:00")
    assert not any(n["es"].startswith("Es temporada") for n in body["notes"])
