"""Reportes «¿Algo está mal?» sobre respuestas del chat (#98), para revisión humana.

No llevan datos personales: con sesión iniciada solo se guarda un id anónimo (hash).
"""

from typing import Literal

from pydantic import ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.models.common import CamelModel

# dato equivocado · fuente caída · otra cosa
FeedbackReason = Literal["wrong-data", "source-down", "other"]


class FeedbackInput(CamelModel):
    """Lo que manda la app. No acepta otros campos: ni nombre, ni correo, ni id de cuenta."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    question: str = Field(min_length=1, max_length=2000)
    answer: str = Field(min_length=1, max_length=8000)
    # Enlaces o títulos de las fuentes que citó la respuesta.
    sources: list[str] = Field(default_factory=list, max_length=20)
    reason: FeedbackReason
    comment: str | None = Field(default=None, max_length=1000)


class FeedbackReport(CamelModel):
    id: str
    question: str
    answer: str
    sources: list[str]
    reason: FeedbackReason
    comment: str | None = None
    # ISO 8601, hora de Zacatecas.
    created_at: str
    # Hash de la cuenta si había sesión; nunca el correo ni el nombre.
    account_id: str | None = None


class FeedbackReceipt(CamelModel):
    id: str
    mock: bool = Field(default=True, alias="_mock")


class FeedbackList(CamelModel):
    items: list[FeedbackReport]
    mock: bool = Field(default=True, alias="_mock")
