"""«¿Algo está mal?» (#98): reportes de respuestas del chat a revisión humana."""

import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.accounts import DemoAccounts, get_accounts

client = TestClient(app)
EMAIL = "ana@example.com"
BODY = {
    "question": "¿A qué hora abre la Mina El Edén?",
    "answer": "Abre de 10:00 a 18:00 todos los días.",
    "sources": ["https://visitmexico.com/en/destino/2272/mina-el-eden"],
    "reason": "wrong-data",
    "comment": "El lunes estaba cerrada.",
}


@pytest.fixture(autouse=True)
def store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    path = tmp_path / "feedback.json"
    monkeypatch.setenv("FEEDBACK_PATH", str(path))
    return path


@pytest.fixture
def demo() -> Iterator[DemoAccounts]:
    backend = DemoAccounts()
    app.dependency_overrides[get_accounts] = lambda: backend
    yield backend
    app.dependency_overrides.clear()


def send(body: dict, headers: dict[str, str] | None = None) -> dict:
    res = client.post("/feedback", json=body, headers=headers or {})
    assert res.status_code == 201, res.text
    return res.json()


def test_post_returns_mock_receipt_and_get_lists_it(store: Path) -> None:
    receipt = send(BODY)
    assert receipt["_mock"] is True
    assert set(receipt) == {"id", "_mock"}

    listed = client.get("/feedback").json()
    assert listed["_mock"] is True
    [item] = listed["items"]
    assert item["id"] == receipt["id"]
    assert item["question"] == BODY["question"]
    assert item["answer"] == BODY["answer"]
    assert item["sources"] == BODY["sources"]
    assert item["reason"] == "wrong-data"
    assert item["comment"] == "El lunes estaba cerrada."
    assert item["createdAt"].endswith("-06:00")
    assert item["accountId"] is None
    # Se guarda en el archivo local.
    assert json.loads(store.read_text())[0]["id"] == receipt["id"]


def test_newest_first() -> None:
    first = send({**BODY, "reason": "source-down"})
    second = send({**BODY, "reason": "other", "comment": None})
    ids = [i["id"] for i in client.get("/feedback").json()["items"]]
    assert ids == [second["id"], first["id"]]


def test_with_session_stores_only_an_anonymous_id(demo: DemoAccounts, store: Path) -> None:
    res = client.post("/auth/signup", json={"email": EMAIL, "password": "minas-del-eden"})
    token = res.json()["session"]["accessToken"]
    user_id = client.get("/me", headers={"Authorization": f"Bearer {token}"}).json()["id"]

    send(BODY, {"Authorization": f"Bearer {token}"})
    send(BODY, {"Authorization": f"Bearer {token}"})

    items = client.get("/feedback").json()["items"]
    ids = {i["accountId"] for i in items}
    assert len(ids) == 1
    anon = ids.pop()
    assert anon and len(anon) == 16
    raw = store.read_text()
    for personal in (EMAIL, "ana", user_id, token):
        assert personal not in raw


def test_expired_session_does_not_block(demo: DemoAccounts) -> None:
    send(BODY, {"Authorization": "Bearer token-que-no-existe"})
    assert client.get("/feedback").json()["items"][0]["accountId"] is None


def test_rejects_personal_fields_and_bad_reason() -> None:
    for extra in ({"email": EMAIL}, {"name": "Ana"}, {"accountId": "x"}):
        assert client.post("/feedback", json={**BODY, **extra}).status_code == 422
    assert client.post("/feedback", json={**BODY, "reason": "spam"}).status_code == 422
    assert client.post("/feedback", json={**BODY, "question": ""}).status_code == 422
    assert client.get("/feedback").json()["items"] == []
