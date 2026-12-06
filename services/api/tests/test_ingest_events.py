"""Eventos automáticos desde la agenda de culturazac.gob.mx (#162), sin red."""

import json
from collections.abc import Iterator
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from app import ingest_events as ing
from app.main import app
from app.services import events

TOKEN = "secreto-de-prueba"
TODAY = date(2026, 3, 20)
TOWNS = [{"id": "guadalupe", "name": {"es": "Guadalupe", "en": "Guadalupe"}}]


def page(start: str, end: str, place: str | None, address: str | None, name: str) -> str:
    ld: dict = {"@context": "http://schema.org", "@type": "Event", "name": name}
    ld |= {"startDate": start, "endDate": end}
    if place:
        ld["location"] = [{"@type": "Place", "name": place, "address": {"streetAddress": address}}]
    return f'<html><script type="application/ld+json">{json.dumps(ld)}</script></html>'


# Copia de lo que publicó la agenda en 2026 (eventos 89999 y 88524), más dos casos de falla.
LIST = [
    {
        "id": 89999,
        "link": "https://culturazac.gob.mx/eventos/alondra/",
        "title": {"rendered": "Alondra de la Parra"},
    },
    {
        "id": 88524,
        "link": "https://culturazac.gob.mx/eventos/napoleon/",
        "title": {"rendered": "José María Napoleón &amp; Mocedades"},
    },
    {
        "id": 88188,
        "link": "https://culturazac.gob.mx/eventos/barranca/",
        "title": {"rendered": "Tragedia en la barranca"},
    },
    {
        "id": 1,
        "link": "https://culturazac.gob.mx/eventos/sin-fecha/",
        "title": {"rendered": "Sin fecha"},
    },
    {"id": 2, "link": "", "title": {"rendered": "Sin página"}},
]
PAGES = {
    "/eventos/alondra/": page(
        "2026-4-5T20:00-6:00",
        "2026-4-5T22:00-6:00",
        "Plaza de Armas",
        "Av. Hidalgo 701, Centro, 98000 Zacatecas, Zacatecas, México",
        "Alondra de la Parra",
    ),
    "/eventos/napoleon/": page(
        "2026-4-7T20:00-6:00",
        "2026-4-7T22:00-6:00",
        "Jardín Juárez",
        "Centro, Guadalupe, Zac.",
        "José María Napoleón &amp; Mocedades",
    ),
    "/eventos/barranca/": page(
        "2026-2-6T17:30-6:00", "2026-2-6T19:45-6:00", None, None, "Tragedia"
    ),
    "/eventos/sin-fecha/": "<html><p>Sin bloque schema.org</p></html>",
}


def handler(request: httpx.Request) -> httpx.Response:
    if request.url.path == ing.LIST_PATH:
        return httpx.Response(200, json=LIST if request.url.params["page"] == "1" else [])
    return httpx.Response(200, text=PAGES[request.url.path])


@pytest.fixture
def source() -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


@pytest.fixture(autouse=True)
def clean(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("ADMIN_TOKEN", TOKEN)
    events.reset()
    yield
    events.reset()


def test_loose_date_reads_eventon_dates_without_zero_padding() -> None:
    assert ing.loose_date("2026-4-5T20:00-6:00") == date(2026, 4, 5)
    assert ing.loose_date("2026-12-31") == date(2026, 12, 31)
    assert ing.loose_date("2026-2-30T10:00") is None
    assert ing.loose_date("pronto") is None
    assert ing.loose_date(None) is None


def test_town_for_tells_capital_from_other_towns() -> None:
    assert ing.town_for("Av. Hidalgo 701, Centro, 98000 Zacatecas, Zacatecas", TOWNS) == (
        None,
        True,
    )
    assert ing.town_for("Centro, Guadalupe, Zac.", TOWNS) == ("guadalupe", True)
    assert ing.town_for(None, TOWNS) == (None, False)


def test_collect_proposes_pending_events_with_their_source(source: httpx.Client) -> None:
    report = ing.collect(source, TODAY)

    by_id = {e.id: e for e in report.proposed}
    assert list(by_id) == ["culturazac-89999-2026-04-05", "culturazac-88524-2026-04-07"]
    alondra = by_id["culturazac-89999-2026-04-05"]
    assert (alondra.origin, alondra.status) == ("auto", "pending")
    assert alondra.source_url == "https://culturazac.gob.mx/eventos/alondra/"
    assert alondra.start == alondra.end == date(2026, 4, 5)
    assert alondra.town_id is None and alondra.reviewed_at == TODAY
    assert "Plaza de Armas" in (alondra.source_note or "")
    napoleon = by_id["culturazac-88524-2026-04-07"]
    assert napoleon.name.es == "José María Napoleón & Mocedades"
    assert napoleon.town_id == "guadalupe"
    assert report.past == 1
    assert report.skipped == [
        "Sin fecha: la página no trae fecha (sin schema.org Event)",
        "Sin página: sin página de origen",
    ]


def test_collect_can_include_past_events(source: httpx.Client) -> None:
    report = ing.collect(source, TODAY, include_past=True)
    barranca = next(e for e in report.proposed if e.id.startswith("culturazac-88188"))
    assert "PROTO: no se pudo saber el municipio" in (barranca.source_note or "")
    assert report.past == 0


def test_load_creates_pending_events_once(source: httpx.Client) -> None:
    proposed = ing.collect(source, TODAY).proposed
    api = TestClient(app)

    first = ing.load(api, "http://testserver", TOKEN, proposed)
    again = ing.load(api, "http://testserver", TOKEN, proposed)
    assert first == {"creados": 2, "ya estaban": 0, "errores": 0}
    assert again == {"creados": 0, "ya estaban": 2, "errores": 0}
    created = events.get("culturazac-89999-2026-04-05")
    assert created is not None and created.status == "pending"
    assert all(e.id != created.id for e in events.active(date(2026, 4, 5)))


def test_main_prints_candidates_without_loading(
    source: httpx.Client, capsys: pytest.CaptureFixture[str]
) -> None:
    assert ing.main(["--todos"], client=source) == 0
    body = json.loads(capsys.readouterr().out)
    assert {e["origin"] for e in body} == {"auto"}
    assert all(e["sourceUrl"] and e["status"] == "pending" for e in body)


def test_main_fails_cleanly_when_the_source_is_down(capsys: pytest.CaptureFixture[str]) -> None:
    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("sin red", request=request)

    assert ing.main([], client=httpx.Client(transport=httpx.MockTransport(down))) == 1
    assert "No se pudo leer" in capsys.readouterr().err
