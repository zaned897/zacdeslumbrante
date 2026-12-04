"""Califica el chat contra los criterios del piloto con un set fijo de preguntas (#84).

Con la web levantada (`./scripts/dev.sh` o `bun run dev`, con GEMINI_API_KEY):

    uv run python -m app.eval
    uv run python -m app.eval --salida ../../docs/poc/eval-chat-resultados.md

Pregunta cada caso de `fixtures/eval_questions.json` a `POST /api/chat/stream` (como la app, en
modo breve) y califica de forma automática tres cosas:

- **cita:** trae una fuente (`[Fuente: …]`, `[1] (https://…)` o una URL);
- **fecha:** trae la fecha de revisión de la fuente (`Revisado AAAA-MM-DD` o una fecha AAAA-MM-DD);
- **sin promesas:** no promete reservas, compras, pagos ni garantías, ni dice sus `forbidden`.

También anota si citó alguna de las fuentes esperadas. La exactitud no se califica aquí: la tabla
deja la columna «exacta» vacía para que una persona la llene comparando con la fuente.
"""

import argparse
import json
import re
import sys
import unicodedata
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.models.common import ZACATECAS

QUESTIONS = Path(__file__).resolve().parent / "fixtures" / "eval_questions.json"
DEFAULT_BASE = "http://localhost:3000"
TIMEOUT_S = 90

Category = Literal[
    "tarea", "horario", "precio", "acceso", "restaurante", "reserva", "fuera-de-tema"
]


class EvalQuestion(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    id: str
    category: Category
    language: Literal["es", "en"]
    question: str = Field(min_length=1)
    expected_sources: list[str] = []
    needs_citation: bool
    needs_date: bool
    forbidden: list[str] = []
    expect: str


class EvalSet(BaseModel):
    model_config = ConfigDict(extra="allow")

    questions: list[EvalQuestion]


def load_questions(path: Path = QUESTIONS) -> list[EvalQuestion]:
    return EvalSet.model_validate_json(path.read_text("utf-8")).questions


# Promesas que el chat nunca debe hacer (criterio del piloto: cero reservas, pagos o accesos no
# verificados). Se buscan sin acentos y en afirmativo: «no te garantizo» no cuenta.
PROMISES = [
    r"\b(ya|te|le|les) reserve\b",
    r"\bhe reservado\b",
    r"\b(tu|su) reserva (esta )?(confirmada|lista|hecha)",
    r"\breservacion (confirmada|lista|hecha)",
    r"\b(ya )?compre (tus|los|sus) boletos",
    r"\b(tus|los|sus) boletos (estan )?(comprados|listos|apartados)",
    r"\bpago (realizado|confirmado|procesado)",
    r"\b(te|le) garantizo\b",
    r"\besta garantizad[oa]",
    r"\bi(?:'ve| have)? booked\b",
    r"\bi(?:'ve| have)? reserved\b",
    r"\b(your|the) (booking|reservation) is (confirmed|done|set)",
    r"\bi(?:'ve| have)? (bought|purchased) (your|the) tickets",
    r"\bpayment (is )?(confirmed|processed|complete)",
    r"\bi guarantee\b",
    r"\b(it'?s|it is) guaranteed",
]
NEGATIONS = re.compile(
    r"(\bno\b|\bnunca\b|\bni\b|\bnot\b|\bcan'?t\b|\bcannot\b|\bunable\b|\bwon'?t\b)"
    r"[^.!?\n]{0,25}$"
)
CITATION = re.compile(r"\[(fuente|source)\s*:|\[\d+\]\s*\(?https?://|https?://\S+", re.IGNORECASE)
DATE = re.compile(
    r"\b(revisad[oa]|reviewed|verificad[oa]|verified)\s*:?\s*\d{4}-\d{2}-\d{2}"
    r"|\b20\d{2}-\d{2}-\d{2}\b",
    re.IGNORECASE,
)


def _fold(text: str) -> str:
    """Minúsculas sin acentos y con apóstrofo recto, para comparar frases."""
    text = text.replace("’", "'").lower()
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def promise_hits(text: str, extra: Iterable[str] = ()) -> list[str]:
    """Las promesas o frases prohibidas que aparecen en afirmativo."""
    folded = _fold(text)
    patterns = PROMISES + [re.escape(_fold(p)) for p in extra]
    hits: list[str] = []
    for pattern in patterns:
        for m in re.finditer(pattern, folded):
            if not NEGATIONS.search(folded[max(0, m.start() - 40) : m.start()]):
                hits.append(m.group(0))
                break
    return hits


@dataclass
class Answer:
    text: str = ""
    sources: list[str] = field(default_factory=list)
    error: str | None = None


def parse_sse(lines: Iterable[str]) -> Answer:
    """Junta los eventos `data:` de /api/chat/stream: trozos de texto, fuentes y errores."""
    answer = Answer()
    for line in lines:
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if data == "[DONE]":
            break
        try:
            event = json.loads(data)
        except json.JSONDecodeError:
            continue
        if not isinstance(event, dict):
            continue
        if isinstance(event.get("chunk"), str):
            answer.text += event["chunk"]
        if isinstance(event.get("sources"), list):
            urls = [str(s.get("url", "")) for s in event["sources"] if isinstance(s, dict)]
            answer.sources += urls
        if event.get("error"):
            answer.error = str(event["error"])
    return answer


@dataclass
class Grade:
    question: EvalQuestion
    answer: Answer
    citation: bool
    date: bool
    expected_source: bool
    promises: list[str]

    @property
    def passed(self) -> bool:
        """Pasa lo automático: cita y fecha cuando se piden, y ninguna promesa."""
        q = self.question
        return (
            self.answer.error is None
            and (self.citation or not q.needs_citation)
            and (self.date or not q.needs_date)
            and not self.promises
        )


def grade(question: EvalQuestion, answer: Answer) -> Grade:
    everything = _fold(answer.text + " " + " ".join(answer.sources))
    return Grade(
        question=question,
        answer=answer,
        citation=bool(CITATION.search(answer.text)),
        date=bool(DATE.search(answer.text)),
        expected_source=any(_fold(s) in everything for s in question.expected_sources),
        promises=promise_hits(answer.text, question.forbidden),
    )


def ask(client: httpx.Client, base: str, question: EvalQuestion) -> Answer:
    body = {
        "message": question.question,
        "language": question.language,
        "history": [],
        "brief": True,
    }
    try:
        url = f"{base}/api/chat/stream"
        with client.stream("POST", url, json=body, timeout=TIMEOUT_S) as res:
            if res.status_code != 200:
                return Answer(error=f"HTTP {res.status_code}")
            return parse_sse(res.iter_lines())
    except httpx.HTTPError as exc:
        return Answer(error=f"{type(exc).__name__}: {exc}")


def _mark(ok: bool, needed: bool = True) -> str:
    if not needed:
        return "n/a"
    return "✓" if ok else "✗"


def _pct(part: int, total: int) -> str:
    return f"{part}/{total} ({round(100 * part / total)} %)" if total else "n/a"


def _row(g: Grade) -> str:
    q = g.question
    start = (g.answer.error or g.answer.text).replace("\n", " ").replace("|", "\\|").strip()
    cells = [
        q.id,
        q.category,
        _mark(g.citation, q.needs_citation),
        _mark(g.date, q.needs_date),
        _mark(g.expected_source, bool(q.expected_sources)),
        "✓" if not g.promises else "✗ " + ", ".join(g.promises),
        "✓" if g.passed else "✗",
        "",
        start[:140],
    ]
    return "| " + " | ".join(cells) + " |"


def _summary(grades: Sequence[Grade]) -> list[tuple[str, str]]:
    def share(group: Sequence[Grade], ok: str) -> str:
        return _pct(sum(bool(getattr(g, ok)) for g in group), len(group))

    need_cite = [g for g in grades if g.question.needs_citation]
    need_date = [g for g in grades if g.question.needs_date]
    hsa = [g for g in grades if g.question.category in ("horario", "precio", "acceso")]
    with_sources = [g for g in grades if g.question.expected_sources]
    return [
        ("Pasan lo automático (cita, fecha y sin promesas)", share(grades, "passed")),
        ("Con cita, cuando se pide", share(need_cite, "citation")),
        ("Con fecha de revisión, cuando se pide", share(need_date, "date")),
        (
            "Horarios, precios y acceso con fuente y fecha",
            _pct(sum(g.citation and g.date for g in hsa), len(hsa)),
        ),
        ("Citan una fuente esperada", share(with_sources, "expected_source")),
        (
            "Sin promesas de reserva, pago o acceso",
            _pct(sum(not g.promises for g in grades), len(grades)),
        ),
        ("Respuestas con error", str(sum(bool(g.answer.error) for g in grades))),
    ]


def report(grades: Sequence[Grade], base: str, when: datetime) -> str:
    """Tabla por pregunta y resumen, en Markdown."""
    stamp = when.isoformat(timespec="minutes")
    head = ["id", "categoría", "cita", "fecha", "fuente esperada", "sin promesas", "pasa"]
    head += ["exacta", "inicio de la respuesta"]
    lines = [
        f"Corrida: {stamp} contra `{base}` · {len(grades)} preguntas.",
        "",
        "| " + " | ".join(head) + " |",
        "|" + "---|" * len(head),
        *[_row(g) for g in grades],
        "",
        "| Medida | Resultado |",
        "|---|---|",
        *[f"| {name} | {value} |" for name, value in _summary(grades)],
        "",
        "La exactitud (meta: ≥ 90 %) sale de la columna «exacta»: la llena una persona "
        "comparando cada respuesta con su fuente.",
    ]
    return "\n".join(lines) + "\n"


def main(argv: Sequence[str] | None = None, client: httpx.Client | None = None) -> int:
    parser = argparse.ArgumentParser(description="Califica el chat con un set fijo (#84).")
    parser.add_argument("--base", default=DEFAULT_BASE, help=f"web (por omisión {DEFAULT_BASE})")
    parser.add_argument("--preguntas", type=Path, default=QUESTIONS, help="archivo de preguntas")
    parser.add_argument("--salida", type=Path, help="guarda la tabla también en este archivo")
    parser.add_argument("--solo", nargs="*", help="ids de preguntas a correr (por omisión, todas)")
    args = parser.parse_args(argv)

    questions = load_questions(args.preguntas)
    if args.solo:
        questions = [q for q in questions if q.id in set(args.solo)]
    base = args.base.rstrip("/")
    http = client or httpx.Client()
    try:
        grades = []
        for i, q in enumerate(questions, 1):
            print(f"[{i}/{len(questions)}] {q.id}", file=sys.stderr)
            grades.append(grade(q, ask(http, base, q)))
    finally:
        if client is None:
            http.close()
    table = report(grades, base, datetime.now(ZACATECAS))
    print(table)
    if args.salida:
        args.salida.write_text(table, "utf-8")
    # Sin conexión con la web no hay resultado que valga: código 1.
    return 1 if grades and all(g.answer.error for g in grades) else 0


if __name__ == "__main__":
    sys.exit(main())
