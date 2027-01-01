from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import (
    account,
    agent,
    challenges,
    collaborators,
    events,
    feedback,
    museums,
    photos,
    recommendations,
    reports,
    season_packages,
    street_life,
    tours,
    towns,
    visits,
    world,
)

app = FastAPI(title="Zacatecas Deslumbrante API", version="0.1.0")

# Express (:3000) es la puerta de entrada; CORS solo para el dev local directo.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST", "PUT", "PATCH"],
    allow_headers=["content-type", "authorization"],
)

app.include_router(account.router)
app.include_router(agent.router)
app.include_router(challenges.router)
app.include_router(collaborators.router)
app.include_router(events.router)
app.include_router(feedback.router)
app.include_router(museums.router)
app.include_router(photos.router)
app.include_router(recommendations.router)
app.include_router(reports.router)
app.include_router(season_packages.router)
app.include_router(street_life.router)
app.include_router(tours.router)
app.include_router(towns.router)
app.include_router(visits.router)
app.include_router(world.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
