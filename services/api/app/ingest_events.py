"""Propone eventos desde la agenda oficial del Instituto Zacatecano de Cultura (#162).

La agenda de culturazac.gob.mx usa el calendario EventON sobre WordPress: la lista sale de su API
(`/wp-json/wp/v2/ajde_events`) y la fecha y el lugar de cada evento, del bloque schema.org `Event`
de su página. Necesita red hacia culturazac.gob.mx.

    uv run python -m app.ingest_events                      # muestra los candidatos, no carga nada
    uv run python -m app.ingest_events --api http://localhost:8000   # los carga como pendientes

Con `--api` hace `POST /events` con `Authorization: Bearer $ADMIN_TOKEN`. Todo lo que crea va con
`origin: "auto"` y `status: "pending"`: no sale en la app hasta que una persona lo revise y lo
publique (`PATCH /events/{id}` con `status: "published"`). Un evento sin página de origen o
sin fecha legible no se propone: se reporta y se salta.

PROTO: sin traducción (el nombre en inglés es el mismo), y sin `placeId` (el lugar va en
`sourceNote` para quien revise). El trabajo programado en producción queda fuera (#162).
"""

import argparse
import html
import json
import os
import re
import sys
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path

import httpx

from app.models.common import ZACATECAS, LocalizedText
from app.models.events import EventInput

SOURCE = "https://culturazac.gob.mx"
LIST_PATH = "/wp-json/wp/v2/ajde_events"
TIMEOUT_S = 30
TOWNS = Path(__file__).resolve().parent / "fixtures" / "towns.json"

LD_JSON = re.compile(r"<script[^>]+application/ld\+json[^>]*>(.*?)</script>", re.S | re.I)
# EventON escribe la fecha sin ceros a la izquierda: «2026-4-5T20:00-6:00».
LOOSE_DATE = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})")


def loose_date(value: str | None) -> date | None:
    """La parte de fecha de un `startDate`/`endDate` de EventON, ya en hora local."""
    m = LOOSE_DATE.match((value or "").strip())
    if not m:
        return None
    try:
        return date(int(m[1]), int(m[2]), int(m[3]))
    except ValueError:
        return None


def _fold(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", plain.lower()).strip()


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", _fold(text)).strip("-") or "evento"


@dataclass
class Found:
    """Lo que dice la página de un evento."""

    wp_id: int
    url: str
    name: str
    start: date
    end: date
    place: str | None
    address: str | None


def _strip_tags(text: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", text)).strip()


def parse_event_page(page: str) -> list[dict]:
    """Los bloques schema.org `Event` de una página (EventON escribe uno por cada repetición)."""
    found = []
    for raw in LD_JSON.findall(page):
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            continue
        for item in data if isinstance(data, list) else [data]:
            if isinstance(item, dict) and item.get("@type") == "Event":
                found.append(item)
    return found


def _place(ld: dict) -> tuple[str | None, str | None]:
    loc = ld.get("location")
    loc = loc[0] if isinstance(loc, list) and loc else loc
    if not isinstance(loc, dict):
        return None, None
    addr = loc.get("address")
    street = addr.get("streetAddress") if isinstance(addr, dict) else addr
    return loc.get("name"), street if isinstance(street, str) else None


def town_for(address: str | None, towns: Sequence[dict]) -> tuple[str | None, bool]:
    """(townId, seguro). La capital da None; sin un lugar claro en la dirección, no es seguro."""
    text = _fold(address or "")
    for t in towns:
        name = _fold(t["name"]["es"]).split(" de ")[0]
        if re.search(rf"\b{re.escape(name)}\b\s*,\s*(zac|zacatecas)\b", text):
            return t["id"], True
    if re.search(r"\b980\d\d\b", text) or re.search(r"\bzacatecas\s*,\s*zac(atecas)?\b", text):
        return None, True
    return None, False


def to_event(found: Found, towns: Sequence[dict], today: date) -> EventInput:
    """El evento pendiente que se propone, siempre con su página de origen."""
    town_id, sure = town_for(found.address, towns)
    where = ", ".join(p for p in (found.place, found.address) if p) or "sin lugar en la fuente"
    note = f"Agenda Cultural del Instituto Zacatecano de Cultura (EventON). Lugar: {where}."
    if not sure:
        note += " PROTO: no se pudo saber el municipio; revisar townId."
    return EventInput.model_validate(
        {
            "id": f"culturazac-{found.wp_id}-{found.start.isoformat()}",
            "kind": "event",
            "name": LocalizedText(es=found.name, en=found.name),
            "start": found.start,
            "end": found.end,
            "townId": town_id,
            "provisional": False,
            "sourceUrl": found.url,
            "sourceNote": note,
            "reviewedAt": today,
            "origin": "auto",
            "status": "pending",
            "_mock": False,
        }
    )


@dataclass
class Report:
    proposed: list[EventInput]
    skipped: list[str]
    past: int


def collect(client: httpx.Client, today: date, include_past: bool = False) -> Report:
    """Lee la agenda y arma los candidatos. Lo que no tiene fecha o página, se salta y se dice."""
    towns = json.loads(TOWNS.read_text("utf-8"))
    towns = towns if isinstance(towns, list) else towns.get("towns", [])
    proposed: list[EventInput] = []
    skipped: list[str] = []
    past = 0
    for page in range(1, 20):
        res = client.get(
            f"{SOURCE}{LIST_PATH}",
            params={"per_page": 100, "page": page, "_fields": "id,link,title"},
            timeout=TIMEOUT_S,
        )
        if res.status_code == 400 or not res.json():
            break  # WordPress responde 400 después de la última página
        res.raise_for_status()
        for item in res.json():
            title = _strip_tags(item.get("title", {}).get("rendered", "")) or f"#{item.get('id')}"
            link = item.get("link")
            if not link:
                skipped.append(f"{title}: sin página de origen")
                continue
            blocks = parse_event_page(client.get(link, timeout=TIMEOUT_S).text)
            if not blocks:
                skipped.append(f"{title}: la página no trae fecha (sin schema.org Event)")
                continue
            for ld in blocks:
                start = loose_date(ld.get("startDate"))
                end = loose_date(ld.get("endDate")) or start
                if start is None or end is None or end < start:
                    skipped.append(f"{title}: fecha ilegible ({ld.get('startDate')!r})")
                    continue
                if end < today and not include_past:
                    past += 1
                    continue
                place, address = _place(ld)
                found = Found(
                    int(item["id"]),
                    link,
                    _strip_tags(ld.get("name") or title),
                    start,
                    end,
                    place,
                    address,
                )
                proposed.append(to_event(found, towns, today))
    return Report(proposed, skipped, past)


def load(
    client: httpx.Client, api: str, token: str, events: Sequence[EventInput]
) -> dict[str, int]:
    """Carga los pendientes en la API. Uno que ya existe (409) no se duplica."""
    counts = {"creados": 0, "ya estaban": 0, "errores": 0}
    for e in events:
        res = client.post(
            f"{api.rstrip('/')}/events",
            json=e.model_dump(mode="json", by_alias=True),
            headers={"Authorization": f"Bearer {token}"},
            timeout=TIMEOUT_S,
        )
        key = {201: "creados", 409: "ya estaban"}.get(res.status_code, "errores")
        counts[key] += 1
        if key == "errores":
            print(f"  {e.id}: HTTP {res.status_code} {res.text[:200]}", file=sys.stderr)
    return counts


def main(argv: Sequence[str] | None = None, client: httpx.Client | None = None) -> int:
    parser = argparse.ArgumentParser(description="Propone eventos desde una fuente oficial (#162).")
    parser.add_argument("--api", help="URL de la API Python para cargarlos como pendientes")
    parser.add_argument("--todos", action="store_true", help="incluye los que ya pasaron")
    args = parser.parse_args(argv)

    today = datetime.now(ZACATECAS).date()
    http = client or httpx.Client(
        follow_redirects=True, headers={"User-Agent": "zacdeslumbrante/0.1 (#162)"}
    )
    try:
        try:
            report = collect(http, today, include_past=args.todos)
        except httpx.HTTPError as exc:
            print(f"No se pudo leer {SOURCE}: {exc}", file=sys.stderr)
            return 1
        print(
            f"{len(report.proposed)} propuestos · {report.past} ya pasaron · "
            f"{len(report.skipped)} saltados",
            file=sys.stderr,
        )
        for line in report.skipped:
            print(f"  saltado: {line}", file=sys.stderr)
        if args.api:
            token = os.environ.get("ADMIN_TOKEN")
            if not token:
                print("Falta ADMIN_TOKEN para cargar en la API.", file=sys.stderr)
                return 1
            print(load(http, args.api, token, report.proposed), file=sys.stderr)
        else:
            body = [e.model_dump(mode="json", by_alias=True) for e in report.proposed]
            print(json.dumps(body, ensure_ascii=False, indent=2))
    finally:
        if client is None:
            http.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
