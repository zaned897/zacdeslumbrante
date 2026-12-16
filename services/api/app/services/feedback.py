"""Reportes «¿Algo está mal?» (#98): se guardan en un archivo JSON local para revisión humana.

PROTO: archivo local en lugar de base de datos. La ruta sale de FEEDBACK_PATH; por defecto
services/api/.data/feedback.json, ignorado por git. En Render el disco es efímero: los reportes se
pierden en cada despliegue. Sin panel de moderación ni avisos a una persona (fuera de alcance).
"""

import hashlib
import json
import os
from datetime import datetime
from pathlib import Path
from threading import Lock
from uuid import uuid4

from app.models.common import ZACATECAS
from app.models.feedback import FeedbackInput, FeedbackReport

DEFAULT_PATH = Path(__file__).resolve().parents[2] / ".data" / "feedback.json"
# PROTO: sal del hash de cuenta. En producción iría en una variable secreta.
DEFAULT_SALT = "zacdes-feedback-proto"
# Tope para que el archivo no crezca sin límite: se van los más viejos.
MAX_REPORTS = 2000

_lock = Lock()


def store_path() -> Path:
    return Path(os.environ.get("FEEDBACK_PATH") or DEFAULT_PATH)


def anonymous_id(user_id: str) -> str:
    """Id estable y anónimo de una cuenta: no se puede volver al id, al correo ni al nombre."""
    salt = os.environ.get("FEEDBACK_SALT") or DEFAULT_SALT
    return hashlib.sha256(f"{salt}:{user_id}".encode()).hexdigest()[:16]


def _read(path: Path) -> list[dict]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return []
    return data if isinstance(data, list) else []


def add(body: FeedbackInput, account_id: str | None, now: datetime | None = None) -> FeedbackReport:
    moment = (now or datetime.now(ZACATECAS)).astimezone(ZACATECAS)
    report = FeedbackReport(
        id=f"fb-{uuid4().hex[:12]}",
        question=body.question,
        answer=body.answer,
        sources=body.sources,
        reason=body.reason,
        comment=body.comment or None,
        created_at=moment.isoformat(timespec="seconds"),
        account_id=account_id,
    )
    path = store_path()
    with _lock:
        stored = _read(path)
        stored.append(report.model_dump(by_alias=True))
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(stored[-MAX_REPORTS:], ensure_ascii=False, indent=1), "utf-8")
        tmp.replace(path)
    return report


def list_all() -> list[FeedbackReport]:
    """Los reportes, del más nuevo al más viejo."""
    with _lock:
        stored = _read(store_path())
    return [FeedbackReport.model_validate(item) for item in reversed(stored)]
