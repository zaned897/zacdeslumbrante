import json
import re
from pathlib import Path

from app.models.riddles import RiddleBank, normalize_answer

ROOT = Path(__file__).resolve().parents[3]
FIXTURE = Path(__file__).resolve().parents[1] / "app" / "fixtures" / "riddles.json"
PLACES_TS = ROOT / "src" / "data" / "places.ts"
KNOWLEDGE_TS = ROOT / "src" / "data" / "knowledgeBase.ts"
# Páginas del INAH consultadas para corregir dos retos; el catálogo no las cita.
INAH_SOURCES = {
    "https://lugares.inah.gob.mx/en/pagina-de-elemento/4430",
    "https://revistas.inah.gob.mx/index.php/boletinmonumentos/article/download/2150/2076/3657",
}


def load_bank() -> RiddleBank:
    return RiddleBank.model_validate(json.loads(FIXTURE.read_text(encoding="utf-8")))


def test_bank_is_mock_and_has_fifteen_entries() -> None:
    bank = load_bank()
    assert bank.mock is True
    assert len(bank.riddles) >= 15
    ids = [r.id for r in bank.riddles]
    assert len(ids) == len(set(ids)), "ids repetidos"
    assert {r.kind for r in bank.riddles} == {"riddle", "trivia"}


def test_place_ids_exist_in_catalog() -> None:
    known = set(re.findall(r"id:\s*'([a-z0-9-]+)'", PLACES_TS.read_text(encoding="utf-8")))
    used = {r.place_id for r in load_bank().riddles}
    assert used <= known, f"placeIds desconocidos: {used - known}"


def test_every_source_is_cited_in_the_repo() -> None:
    """Cada sourceUrl la citan places.ts o knowledgeBase.ts, o está en INAH_SOURCES."""
    cited = set(re.findall(r"https?://[^'\s]+", PLACES_TS.read_text(encoding="utf-8")))
    cited |= set(re.findall(r"https?://[^'\s]+", KNOWLEDGE_TS.read_text(encoding="utf-8")))
    cited |= INAH_SOURCES
    for r in load_bank().riddles:
        assert str(r.source_url) in cited, f"{r.id}: fuente no citada en el repo"
        assert r.source_note, f"{r.id}: falta sourceNote"


def test_answers_accept_case_and_accent_variants() -> None:
    assert normalize_answer("  Teatro  CALDERÓN! ") == "teatro calderon"
    bank = {r.id: r for r in load_bank().riddles}
    assert bank["acertijo-mina"].accepts("mina el eden")
    assert bank["acertijo-mina"].accepts("MINA EL EDÉN")
    assert bank["acertijo-bufa"].accepts("la bufa", "en")
    assert bank["trivia-bufa-santuario"].accepts("nuestra senora del patrocinio")
    assert not bank["acertijo-mina"].accepts("Catedral")


def test_answers_do_not_clash_between_places() -> None:
    """Un acertijo de lugar no acepta la respuesta de otro lugar."""
    owner: dict[str, str] = {}
    for r in load_bank().riddles:
        if r.kind != "riddle":
            continue
        for answer in r.answers.es + r.answers.en:
            key = normalize_answer(answer)
            assert owner.setdefault(key, r.place_id) == r.place_id, (
                f"«{answer}» sirve para dos lugares"
            )
