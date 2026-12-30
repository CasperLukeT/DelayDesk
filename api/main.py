"""Serve the same historical orders as the public planner."""

import json
import os
from datetime import date
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, FastAPI, HTTPException, Query, Response
from fastapi import Path as PathParam
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import dispatch, lexical
from .assistant import Assistant
from .explanations import ExplanationIndex
from .models import (
    Comparison, Day, Evidence, PlaybookAnswer, PlaybookNote, Policy, Question, Queue,
    Readiness, Replay, RetrievalRequest, RetrievalResult, RiskExplanation,
)
from .retrieval import Match, Retriever

WEB = Path(__file__).resolve().parents[1] / "web"
history = Replay.model_validate_json((WEB / "public/replay.json").read_bytes())
explanations = ExplanationIndex(WEB / "public/explanations", history)
playbook = json.loads((WEB / "public/playbook.json").read_bytes())
notes = {note["id"]: PlaybookNote.model_validate(note) for note in playbook["notes"]}
retriever = Retriever(
    playbook, os.getenv("DELAYDESK_ENCODER", ""),
    use_postgres=os.getenv("DELAYDESK_VECTOR_STORE") == "pgvector",
)
assistant = Assistant(os.getenv("DELAYDESK_OLLAMA_HOST", ""))

app = FastAPI(
    title="DelayDesk",
    version="1.0.0",
    description=(
        "Replay historical dispatch decisions in Brazil. Risk scores are computed offline at "
        "order approval. Flagging a late order does not establish that it could have been saved."
    ),
    license_info={
        "name": "Olist data · CC BY-NC-SA 4.0",
        "url": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    },
)
app.add_middleware(GZipMiddleware, minimum_size=1024)
router = APIRouter(prefix="/api/v1")
Capacity = Annotated[int, Query(ge=1, le=50, description="Maximum orders to fast-track each day")]


@app.get("/healthz", tags=["Service"])
def health():
    """Report the loaded replay and configured services without contacting them."""
    return {
        "status": "ok", "orders": history.metrics.orders, "retrieval": retriever.mode,
        "assistant_configured": bool(assistant.host),
    }


@app.get(
    "/readyz", tags=["Service"],
    responses={503: {"model": Readiness, "description": "A configured service is unavailable"}},
)
def readiness(response: Response) -> Readiness:
    """Check that the configured search index and local model are available."""
    search = retriever.ready()
    model = assistant.model_status()
    ready = search and model in {"disabled", "ready"}
    if not ready:
        response.status_code = 503
    return Readiness(
        status="ready" if ready else "unavailable",
        retrieval=retriever.mode if search else "unavailable",
        assistant=model,
    )


@router.get("/days", tags=["Dispatch"])
def list_days() -> list[Day]:
    """List the available approval dates and their eligible volumes."""
    return [Day(date=day, eligible=len(history.days[day])) for day in sorted(history.days)]


@router.get("/mornings", tags=["Morning checks"])
def morning_results():
    """Compare support checks before the promised day, including recorded outcomes."""
    return FileResponse(WEB / "public/mornings.json", media_type="application/json")


@router.get("/mornings/{capacity}", tags=["Morning checks"])
def morning_orders(capacity: int):
    """Return all three lists for each morning at a daily limit of 5, 10, 20, 30 or 50."""
    if capacity not in (5, 10, 20, 30, 50):
        raise HTTPException(422, "Choose 5, 10, 20, 30 or 50 daily checks.")
    return FileResponse(WEB / f"public/mornings/{capacity}.json", media_type="application/json")


@router.get("/queue/{day}", tags=["Dispatch"], response_model_exclude_defaults=True)
def get_queue(
    day: date,
    policy: Policy = "transit",
    capacity: Capacity = 20,
    reveal: bool = False,
) -> Queue:
    """Prioritize orders by travel time, deadline or original delay risk. Set reveal=true for outcomes."""
    if day not in history.days:
        raise HTTPException(404, "No orders on this date. Check /api/v1/days for available dates.")
    return dispatch.queue(day, history.days[day], policy, capacity, reveal)


@router.get("/explanations/{order_id}", tags=["Dispatch"])
def explain_risk(order_id: Annotated[str, PathParam(pattern="^[a-fA-F0-9]{8}$")]) -> RiskExplanation:
    """Explain one planner score at approval. Add the contributions to the baseline in log-odds space."""
    explanation = explanations.get(order_id.upper())
    if explanation is None:
        raise HTTPException(404, "Unknown order code. Use an order ID from the queue.")
    return explanation


@router.get("/compare", tags=["Evaluation"])
def compare_policies(
    capacity: Capacity = 20,
    start: date | None = None,
    end: date | None = None,
) -> Comparison:
    """Count flagged delays at equal capacity over an inclusive approval date range."""
    if start and end and start > end:
        raise HTTPException(422, "Start must be on or before end.")
    days = {
        day: batch for day, batch in history.days.items()
        if (start is None or day >= start) and (end is None or day <= end)
    }
    if not days:
        raise HTTPException(404, "No eligible orders in this date range.")
    return dispatch.compare(days, capacity)


@router.get("/replay", tags=["Evaluation"])
def get_replay() -> Replay:
    """Return the full dashboard snapshot, including historical outcomes."""
    return history


@router.get("/playbook", tags=["Playbook"])
def find_notes(
    q: Annotated[str, Query(max_length=240)] = "",
    limit: Annotated[int | None, Query(ge=1, le=20)] = None,
) -> list[PlaybookNote]:
    """Browse the handbook or retrieve matching notes with their source references."""
    count = limit or (5 if q.strip() else len(notes))
    return [notes[key] for key in lexical.search(playbook, q, count)]


def search_notes(question: str, limit: int) -> list[Match]:
    try:
        return retriever.search(question, limit)
    except ConnectionError as error:
        raise HTTPException(503, str(error)) from None


@router.post("/retrieve", tags=["Playbook"])
def retrieve(request: RetrievalRequest) -> RetrievalResult:
    """Find source notes by meaning and keywords when the local encoder is available."""
    matches = search_notes(request.question, request.limit)
    return RetrievalResult(backend=retriever.mode, matches=[
        Evidence(note=notes[hit.id], cosine=hit.cosine, keyword_rank=hit.keyword_rank)
        for hit in matches
    ])


@router.post("/ask", tags=["Playbook"], response_model_exclude_none=True)
def ask(request: Question) -> PlaybookAnswer:
    """Answer from cited handbook passages or return the available sources without a draft."""
    matches = search_notes(request.question, limit=3)
    return assistant.answer(request.question, [notes[hit.id] for hit in matches], retriever.mode)


@router.get("/playbook/{note_id}", tags=["Playbook"])
def get_note(note_id: str) -> PlaybookNote:
    """Resolve a playbook citation such as DD-03."""
    note = notes.get(note_id.upper())
    if note is None:
        raise HTTPException(404, "Unknown playbook note")
    return note


app.include_router(router)
if (WEB / "dist/index.html").is_file():
    app.mount("/", StaticFiles(directory=WEB / "dist", html=True), name="planner")
