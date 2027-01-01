from fastapi import APIRouter, HTTPException

from app.models.visits import VisitCheck, VisitResult
from app.services import visits

router = APIRouter(tags=["visits"])


@router.post("/visits/check", response_model=VisitResult, response_model_by_alias=True)
def post_visit_check(visit: VisitCheck) -> VisitResult:
    """¿Se sella la parada? Por ubicación, con código opcional (#448). No guarda nada."""
    place = visits.place(visit.place_id)
    if place is None:
        raise HTTPException(status_code=404, detail=f"No hay un lugar '{visit.place_id}'")
    return visits.check(place, visit)
