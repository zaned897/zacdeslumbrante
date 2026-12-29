import json
from datetime import datetime
from functools import cache
from pathlib import Path

from app.models.season_packages import SeasonPackage

FOLDER = Path(__file__).resolve().parent.parent / "fixtures" / "temporadas"
SCHEMA_FILE = FOLDER / "schema.json"


def read_packages(folder: Path = FOLDER) -> tuple[SeasonPackage, ...]:
    """Valida cada `<seasonId>-<año>.json` de la carpeta; el nombre del archivo es el id."""
    packages: list[SeasonPackage] = []
    for path in sorted(folder.glob("*.json")):
        if path == SCHEMA_FILE:
            continue
        package = SeasonPackage.model_validate(json.loads(path.read_text(encoding="utf-8")))
        if package.id != path.stem:
            raise ValueError(f"{path.name}: el id del paquete es {package.id}")
        packages.append(package)
    check_no_ties(packages)
    return tuple(sorted(packages, key=lambda p: (p.priority, p.starts)))


def check_no_ties(packages: list[SeasonPackage]) -> None:
    """Dos paquetes que se enciman no pueden tener la misma prioridad: siempre gana uno."""
    for i, a in enumerate(packages):
        for b in packages[i + 1 :]:
            overlap = a.lights_on < b.lights_off and b.lights_on < a.lights_off
            if overlap and a.priority == b.priority:
                raise ValueError(f"{a.id} y {b.id} se enciman con la misma prioridad")


@cache
def packages() -> tuple[SeasonPackage, ...]:
    return read_packages()


def active_package(moment: datetime) -> SeasonPackage | None:
    """El único paquete encendido en ese instante: el de menor prioridad entre los que aplican."""
    return next((p for p in packages() if p.is_on(moment)), None)
