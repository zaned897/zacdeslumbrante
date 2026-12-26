from fastapi import APIRouter, HTTPException

from app.models.season_packages import ActivePackage
from app.services.season_packages import active_package
from app.services.world import parse_at

router = APIRouter(tags=["season-packages"])


@router.get("/season-packages/active", response_model=ActivePackage, response_model_by_alias=True)
def get_active_package(at: str | None = None) -> ActivePackage:
    """Paquete encendido en `at` (ISO 8601; sin zona, hora de Zacatecas; sin `at`, ahora)."""
    try:
        moment = parse_at(at)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return ActivePackage(at=moment, package=active_package(moment))
