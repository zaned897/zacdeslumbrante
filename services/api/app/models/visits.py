"""Verificar la llegada a una parada (#448): por ubicación, con un código opcional en el lugar.

Anónimo: no guarda quién preguntó ni dónde estaba. El registro de visitas vive en el dispositivo
(`src/pet/visits.ts`); esto solo dice si la parada se sella.
"""

from typing import Literal, Self

from pydantic import ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

from app.models.common import ID_MAX_LENGTH, CamelModel

VisitMethod = Literal["ubicacion", "codigo"]
CodeStatus = Literal["correcto", "incorrecto"]


class VisitCheck(CamelModel):
    """Lo que manda la app al llegar. Ubicación, código o los dos; nada más."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    place_id: str = Field(min_length=1, max_length=ID_MAX_LENGTH)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    # Precisión del GPS en metros, como la da el navegador (`coords.accuracy`).
    accuracy_m: float | None = Field(default=None, ge=0, le=10_000)
    code: str | None = Field(default=None, min_length=1, max_length=40)

    @model_validator(mode="after")
    def location_or_code(self) -> Self:
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat y lng van juntos")
        if self.lat is None and self.code is None:
            raise ValueError("manda la ubicación (lat, lng), un código o los dos")
        return self


class VisitResult(CamelModel):
    place_id: str
    # True si la parada se sella: dentro del radio con buena precisión, o con el código correcto.
    sealed: bool
    # Cómo se selló; None si no se selló. Con los dos, gana la ubicación.
    method: VisitMethod | None = None
    radius_m: int
    # Distancia al lugar; None si no mandó ubicación.
    distance_m: int | None = None
    # Dentro del radio, pero la precisión del GPS es peor que el radio: la app pregunta
    # «¿Estás en …?» antes de sellar (docs/design/mecanicas.md).
    confirm: bool = False
    # None si no mandó código.
    code: CodeStatus | None = None
    mock: bool = Field(default=True, alias="_mock")
