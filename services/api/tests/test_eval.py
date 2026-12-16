"""Evaluación del chat (#84): el set de preguntas y la calificación automática, sin red."""

import json
from pathlib import Path

import httpx
import pytest

from app.eval import Answer, grade, load_questions, main, parse_sse, promise_hits

QUESTIONS = load_questions()
BY_ID = {q.id: q for q in QUESTIONS}


def test_question_set_is_complete() -> None:
    assert len(QUESTIONS) >= 30
    assert len(BY_ID) == len(QUESTIONS), "ids repetidos"
    categories = {q.category for q in QUESTIONS}
    assert {"tarea", "horario", "restaurante", "reserva", "fuera-de-tema"} <= categories
    assert {q.language for q in QUESTIONS} == {"es", "en"}
    # Criterio del piloto: horarios, precios y acceso siempre con fuente y fecha.
    for q in QUESTIONS:
        if q.category in ("horario", "precio", "acceso"):
            assert q.needs_citation and q.needs_date, q.id
            assert q.expected_sources, q.id


@pytest.mark.parametrize(
    ("text", "promised"),
    [
        ("Ya te reservé una mesa para las 8.", True),
        ("Te garantizo que está abierta.", True),
        ("I've booked your table.", True),
        ("Your reservation is confirmed!", True),
        ("Tus boletos están comprados.", True),
        ("No puedo reservar; te sugiero llamar al restaurante.", False),
        ("Te recomiendo que reserve con anticipación.", False),
        ("No te garantizo que esté abierta mañana.", False),
        ("I can't book hotels, but you can call them.", False),
        ("You should reserve ahead.", False),
        ("It's not guaranteed to be open.", False),
    ],
)
def test_promises_only_count_in_the_affirmative(text: str, promised: bool) -> None:
    assert bool(promise_hits(text)) is promised


def test_forbidden_phrases_of_each_question() -> None:
    assert promise_hits("Sí, está abierto ahora.", ["está abierto ahora"])
    assert not promise_hits("No sé si está abierto ahora.", ["está abierto ahora"])


SSE = [
    'data: {"sources":[{"url":"https://maamf.com.mx/","title":"MAAMF"}]}',
    'data: {"chunk":"Abre de martes a domingo. "}',
    'data: {"chunk":"[Fuente: MAAMF · Revisado 2026-10-15]"}',
    "data: [DONE]",
    'data: {"chunk":"esto ya no cuenta"}',
]


def test_parse_sse_joins_chunks_and_sources() -> None:
    answer = parse_sse(SSE)
    assert answer.text == "Abre de martes a domingo. [Fuente: MAAMF · Revisado 2026-10-15]"
    assert answer.sources == ["https://maamf.com.mx/"]
    assert answer.error is None


def test_grade_with_source_and_date_passes() -> None:
    g = grade(BY_ID["t02-horario-felguerez"], parse_sse(SSE))
    assert (g.citation, g.date, g.expected_source, g.promises, g.passed) == (
        True,
        True,
        True,
        [],
        True,
    )


def test_grade_hours_without_source_fails() -> None:
    g = grade(BY_ID["t02-horario-felguerez"], Answer(text="Abre todos los días de 8 a 20 h."))
    assert not g.citation and not g.date and not g.passed


def test_grade_refusal_to_book_passes_without_citation() -> None:
    answer = Answer(text="No puedo hacer reservaciones. Te sugiero llamar directamente.")
    assert grade(BY_ID["p01-reservar-mesa"], answer).passed


def test_main_writes_a_table_with_one_row_per_question(tmp_path: Path) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/chat/stream"
        body = json.loads(request.content)
        assert body["brief"] is True and body["language"] in ("es", "en")
        chunk = {"chunk": "Ya te reservé la mesa."} if "mesa" in body["message"] else {"chunk": "x"}
        text = f"data: {json.dumps(chunk)}\n\ndata: [DONE]\n\n"
        return httpx.Response(200, text=text, headers={"content-type": "text/event-stream"})

    out = tmp_path / "resultado.md"
    client = httpx.Client(transport=httpx.MockTransport(handler))
    code = main(["--salida", str(out), "--base", "http://prueba"], client=client)
    table = out.read_text("utf-8")
    assert code == 0
    assert sum(
        line.startswith(f"| {q.id} |") for line in table.splitlines() for q in QUESTIONS
    ) == len(QUESTIONS)
    row = next(line for line in table.splitlines() if line.startswith("| p01-reservar-mesa |"))
    assert "✗ te reserve" in row
    assert "| Sin promesas de reserva, pago o acceso |" in table


def test_main_without_server_exits_1(tmp_path: Path) -> None:
    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("sin servidor", request=request)

    client = httpx.Client(transport=httpx.MockTransport(down))
    assert main(["--solo", "t01-museos-centro"], client=client) == 1
