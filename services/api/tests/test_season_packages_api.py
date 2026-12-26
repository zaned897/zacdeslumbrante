"""Paquete de temporada encendido, para la ciudad 3D (#212)."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.services.season_packages import FOLDER, SCHEMA_FILE

client = TestClient(app)
ROOT = Path(__file__).resolve().parents[3]
# Respaldo del front si la API no contesta o no tiene la ruta (la preview usa la de producción).
LOCAL = ROOT / "public/data/temporadas"


def active(at: str) -> dict | None:
    res = client.get("/season-packages/active", params={"at": at})
    assert res.status_code == 200
    return res.json()["package"]


def test_navidad_is_on_during_the_festival() -> None:
    package = active("2026-12-20T12:00:00-06:00")
    assert package is not None
    assert package["id"] == "navidad-2026"
    assert package["sky"] == {"forceNight": False}
    assert package["_mock"] is True
    assert all("_mock" in piece for piece in package["pieces"])


def test_navidad_goes_off_at_midnight_of_january_7_in_zacatecas() -> None:
    assert active("2027-01-06T23:59:59-06:00")["id"] == "navidad-2026"
    assert active("2027-01-07T00:00:00-06:00") is None
    # La misma medianoche dicha en UTC.
    assert active("2027-01-07T05:59:59Z")["id"] == "navidad-2026"
    assert active("2027-01-07T06:00:00Z") is None
    # Sin zona, la hora es la de Zacatecas.
    assert active("2027-01-07T00:00:00") is None


def test_navidad_starts_on_december_1() -> None:
    assert active("2026-11-30T23:59:59-06:00") is None
    assert active("2026-12-01T00:00:00-06:00")["id"] == "navidad-2026"


def test_bad_at_is_422() -> None:
    assert client.get("/season-packages/active", params={"at": "mañana"}).status_code == 422


def test_local_copies_match_the_fixtures() -> None:
    """Cada paquete copiado en public/data/temporadas es idéntico al de la API."""
    copies = sorted(LOCAL.glob("*.json"))
    assert copies, "falta el respaldo local de navidad-2026"
    for copy in copies:
        original = FOLDER / copy.name
        assert original.exists() and original != SCHEMA_FILE, f"{copy.name} no está en la API"
        assert copy.read_bytes() == original.read_bytes(), f"{copy.name} difiere de la API"
