"""Banco de acertijos y trivias del centro (#224).

Lo comparten el acertijo del día (#209), los retos de tesoros (#221) y las misiones (#219).
"""

import unicodedata
from typing import Literal

from pydantic import Field, HttpUrl

from app.models.common import CamelModel, LocalizedText


def normalize_answer(text: str) -> str:
    """Respuesta lista para comparar: sin mayúsculas, acentos, signos ni espacios de más."""
    sin_acentos = "".join(
        c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)
    )
    solo_letras = "".join(c if c.isalnum() else " " for c in sin_acentos.casefold())
    return " ".join(solo_letras.split())


class LocalizedAnswers(CamelModel):
    es: list[str] = Field(min_length=1)
    en: list[str] = Field(min_length=1)


class Riddle(CamelModel):
    id: str
    place_id: str
    kind: Literal["riddle", "trivia"]
    question: LocalizedText
    answers: LocalizedAnswers
    hint: LocalizedText
    source_url: HttpUrl
    source_note: str

    def accepts(self, guess: str, lang: Literal["es", "en"] = "es") -> bool:
        """¿La respuesta coincide con alguna aceptada, sin importar mayúsculas ni acentos?"""
        aceptadas = {normalize_answer(a) for a in getattr(self.answers, lang)}
        return normalize_answer(guess) in aceptadas


class RiddleBank(CamelModel):
    riddles: list[Riddle]
    mock: bool = Field(default=True, alias="_mock")
