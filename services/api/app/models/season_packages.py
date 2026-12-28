"""Formato del paquete de temporada (#211, épica #210, propuesta T del #445).

Un paquete es una temporada en un año (`navidad-2026`). El mapa base no cambia: el paquete solo trae
fechas, paleta, efectos del catálogo y piezas (adornos) puestas sobre calles, puntos o edificios.
Para el año siguiente se duplica el archivo y se cambian fechas y fuentes. La guía está en
`docs/TEMPORADAS.md`; los ejemplos, en `app/fixtures/temporadas/`.

El JSON va en camelCase. `app/fixtures/temporadas/schema.json` es el JSON Schema que sale de estos
modelos, para que el front (#212) valide sin leer Python.
"""

import re
from datetime import date, datetime, time, timedelta
from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

from app.models.common import ZACATECAS, CamelModel, LocalizedText

SCHEMA_VERSION = 1
HEX_COLOR = r"^#[0-9A-Fa-f]{6}$"
SLUG = r"^[a-z0-9]+(-[a-z0-9]+)*$"
# El terreno de la maqueta: el mismo `bbox` que `CENTRO_BBOX` en src/data/centroPoints.ts.
CENTRO_BBOX = {"west": -102.596, "south": 22.756, "east": -102.548, "north": 22.794}

EffectType = Literal["petalos", "cohetes", "papelPicado", "carrera", "lluvia", "nieve"]
"""Catálogo de efectos de la ciudad 3D. Los cinco primeros eran banderas de `seasons.ts`; `nieve`
cae solo sobre las piezas del paquete (#212, pedido del dueño del 27 dic)."""


class Source(CamelModel):
    """De dónde sale un dato. Sin `url`, la nota dice con qué se confirma."""

    note: str = Field(min_length=1)
    url: str | None = Field(default=None, pattern=r"^https?://")
    reviewed_at: date | None = None


class Palette(CamelModel):
    """Cinco colores con papel fijo (propuesta T: oro para líneas, luz para lo que brilla, vino para
    lo sellado, hoja para leer). Es la paleta del paquete: no reemplaza los tokens de la app."""

    background: str = Field(pattern=HEX_COLOR)
    wine: str = Field(pattern=HEX_COLOR)
    gold: str = Field(pattern=HEX_COLOR)
    light: str = Field(pattern=HEX_COLOR)
    paper: str = Field(pattern=HEX_COLOR)


class Style(CamelModel):
    id: str = Field(pattern=SLUG)
    name: LocalizedText
    palette: Palette


class Sky(CamelModel):
    """`forceNight` solo pinta de noche las superficies 2D de temporada; la ciudad 3D sigue la hora
    real (Map3DView nunca fuerza la noche por temporada)."""

    force_night: bool = False


class Effect(CamelModel):
    type: EffectType
    params: dict[str, str | float | bool] = Field(default_factory=dict)


class Point(CamelModel):
    lat: float
    lng: float

    @model_validator(mode="after")
    def _inside_terrain(self) -> "Point":
        b = CENTRO_BBOX
        if not (b["south"] <= self.lat <= b["north"] and b["west"] <= self.lng <= b["east"]):
            raise ValueError("el punto cae fuera del terreno de la maqueta")
        return self


class Anchor(CamelModel):
    """Dónde va una pieza: un lugar del catálogo (`places.json`) o un punto. Nunca los dos."""

    place_id: str | None = Field(default=None, pattern=SLUG)
    point: Point | None = None

    @model_validator(mode="after")
    def _exactly_one(self) -> "Anchor":
        if (self.place_id is None) == (self.point is None):
            raise ValueError("el ancla lleva placeId o point, uno solo")
        return self


AlleyClass = Literal["pedestrian", "living_street", "steps", "footway"]


class Alleys(CamelModel):
    """Callejones por tipo de vía de OSM, porque `public/data/centro-calles.json` no trae nombres:
    las vías de esos tipos cuyo punto medio queda a `radius_m` del ancla.
    Pedido del dueño del 28 dic (#212)."""

    near: Anchor
    radius_m: float = Field(gt=0, le=2000)
    road_classes: list[AlleyClass] = Field(min_length=1)


class PieceBase(CamelModel):
    id: str = Field(pattern=SLUG)
    name: LocalizedText
    source: Source
    # true solo si la fuente dice la pieza y su lugar en texto. Lo visto en fotos, false.
    verified: bool
    # Qué falta confirmar. Obligatorio si `verified` es false.
    pending: str | None = None
    mock: bool = Field(default=True, alias="_mock")

    @model_validator(mode="after")
    def _pending_when_unverified(self) -> "PieceBase":
        if not self.verified and not self.pending:
            raise ValueError(f"{self.id}: una pieza sin verificar dice qué falta en `pending`")
        return self


class Tunel(PieceBase):
    """Arcos de luz seguidos sobre un tramo de calle (reusa el trazo de la ruta de la carrera)."""

    type: Literal["tunel"]
    street: str
    toward: Anchor | None = None


class Arco(PieceBase):
    """Un arco (modelo) en un punto."""

    type: Literal["arco"]
    model: str = Field(pattern=SLUG)
    at: Anchor | None = None
    # En vez de un punto: un arco cada tantos metros sobre los callejones.
    alleys: Alleys | None = None


class Modelo(PieceBase):
    """Un modelo suelto en un punto (el árbol, un altar)."""

    type: Literal["modelo"]
    model: str = Field(pattern=SLUG)
    at: Anchor
    height_m: float | None = Field(default=None, gt=0)


class Zona(PieceBase):
    """Un área con varios modelos y, si se pide, reflectores al cielo."""

    type: Literal["zona"]
    at: Anchor
    models: list[str] = Field(min_length=1)
    sky_beams: bool = False


class Cascada(PieceBase):
    """Cortinas de luz sobre calles (reusa los puntos sobre calles de los pétalos)."""

    type: Literal["cascada"]
    streets: list[str] = Field(default_factory=list)
    alleys: Alleys | None = None


class Fachada(PieceBase):
    """Resalta un edificio; puede traer un modelo delante (el nacimiento)."""

    type: Literal["fachada"]
    building: Anchor
    model: str | None = Field(default=None, pattern=SLUG)


Piece = Annotated[Tunel | Arco | Modelo | Zona | Cascada | Fachada, Field(discriminator="type")]


class ActivityStop(CamelModel):
    id: str = Field(pattern=SLUG)
    name: LocalizedText
    piece_id: str | None = None
    at: Anchor | None = None


class Activity(CamelModel):
    """Forma mínima; la pantalla y los sellos son #446. Debutan en Semana Santa 2027."""

    id: str = Field(pattern=SLUG)
    name: LocalizedText
    stops: list[ActivityStop] = Field(min_length=1)
    reward_id: str | None = None


class Reward(CamelModel):
    """Forma mínima; la medalla por paquete es #447."""

    id: str = Field(pattern=SLUG)
    name: LocalizedText


class SeasonPackage(CamelModel):
    schema_version: Literal[1] = SCHEMA_VERSION
    id: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*-\d{4}$")
    # El id de la temporada que se repite cada año (`navidad`); igual a `SeasonId` de seasons.ts.
    season_id: str = Field(pattern=SLUG)
    year: int = Field(ge=2000, le=2100)
    name: LocalizedText
    # Cómo se dice la fecha en el chip cuando no basta con las fechas («fin de agosto»).
    date_label: LocalizedText | None = None
    # Días inclusivos en hora de Zacatecas: el paquete se enciende a las 00:00 de `starts` y se
    # apaga a las 00:00 del día siguiente a `ends`.
    starts: date
    ends: date
    # Menor gana. Las fiestas van antes que las temporadas base; nunca hay dos paquetes encendidos.
    priority: int = Field(ge=0)
    # true hasta confirmar la fecha con la fuente oficial de ese año.
    provisional: bool
    source: Source
    accent: str = Field(pattern=HEX_COLOR)
    style: Style | None = None
    sky: Sky = Field(default_factory=Sky)
    effects: list[Effect] = Field(default_factory=list)
    # Las paradas de los recorridos pueden soltar el meteorito legendario (#65, #74).
    legendary_drops: bool = False
    pet_outfit: str | None = Field(default=None, pattern=SLUG)
    pieces: list[Piece] = Field(default_factory=list)
    activities: list[Activity] = Field(default_factory=list)
    rewards: list[Reward] = Field(default_factory=list)
    mock: bool = Field(default=True, alias="_mock")

    @field_validator("effects")
    @classmethod
    def _no_repeated_effects(cls, effects: list[Effect]) -> list[Effect]:
        types = [e.type for e in effects]
        if len(types) != len(set(types)):
            raise ValueError("un efecto va una sola vez")
        return effects

    @model_validator(mode="after")
    def _coherent(self) -> "SeasonPackage":
        if not re.fullmatch(rf"{re.escape(self.season_id)}-{self.year}", self.id):
            raise ValueError("el id es `<seasonId>-<year>`")
        if self.starts.year != self.year:
            raise ValueError("el paquete empieza en su año")
        if self.ends < self.starts:
            raise ValueError("`ends` no puede ser antes de `starts`")
        ids = [p.id for p in self.pieces]
        if len(ids) != len(set(ids)):
            raise ValueError("los ids de las piezas no se repiten")
        known = set(ids)
        reward_ids = {r.id for r in self.rewards}
        for activity in self.activities:
            for stop in activity.stops:
                if stop.piece_id is not None and stop.piece_id not in known:
                    raise ValueError(f"{activity.id}: la parada {stop.id} apunta a otra pieza")
            if activity.reward_id is not None and activity.reward_id not in reward_ids:
                raise ValueError(f"{activity.id}: la recompensa no está en `rewards`")
        return self

    @property
    def lights_on(self) -> datetime:
        return datetime.combine(self.starts, time(), ZACATECAS)

    @property
    def lights_off(self) -> datetime:
        """El primer instante en que el paquete ya no está encendido."""
        return datetime.combine(self.ends + timedelta(days=1), time(), ZACATECAS)

    def is_on(self, moment: datetime) -> bool:
        if moment.tzinfo is None:
            raise ValueError("la hora lleva zona")
        return self.lights_on <= moment < self.lights_off


class ActivePackage(CamelModel):
    """Respuesta de `GET /season-packages/active` (#212): el paquete encendido en `at`, o null."""

    at: datetime
    package: SeasonPackage | None
