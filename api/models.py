from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, NonNegativeInt, model_validator
from pydantic.alias_generators import to_camel

Policy = Literal["transit", "risk", "deadline"]
Probability = Annotated[float, Field(ge=0, le=1)]
RetrievalBackend = Literal["keyword", "memory", "pgvector"]


class Readiness(BaseModel):
    status: Literal["ready", "unavailable"]
    retrieval: RetrievalBackend | Literal["unavailable"]
    assistant: Literal["disabled", "ready", "missing", "unavailable"]


class SnapshotRow(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, extra="forbid")


class PlaybookNote(SnapshotRow):
    id: str = Field(pattern=r"^DD-\d{2}$")
    title: str
    kind: Literal["Dispatch guidance", "Replay finding", "Method", "Cost scenario"]
    text: str
    detail: str
    action: str
    view: Literal["planner", "performance", "segments", "budget"]
    source: str = Field(description="Evidence file relative to the repository root")
    source_label: str


class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    question: str = Field(min_length=1, max_length=240)


class RetrievalRequest(Question):
    limit: int = Field(default=3, ge=1, le=5)


class Evidence(BaseModel):
    note: PlaybookNote
    keyword_rank: int | None
    cosine: float | None = Field(description="Cosine similarity, not a probability")


class RetrievalResult(BaseModel):
    backend: RetrievalBackend
    matches: list[Evidence]


class AnswerPoint(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    note_id: str = Field(pattern=r"^DD-\d{2}$")
    section: Literal["text", "detail", "action"]
    text: str = Field(min_length=12, max_length=340)


class AnswerDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    points: list[AnswerPoint] = Field(max_length=3)


class PlaybookAnswer(AnswerDraft):
    status: Literal["answered", "no_evidence", "sources_only"]
    reason: Literal["no_match", "unsupported", "not_configured", "busy", "unavailable", "unverified"] | None = None
    backend: RetrievalBackend
    model: str | None = None
    sources: list[PlaybookNote]


class Order(SnapshotRow):
    id: str
    seller: str = Field(pattern=r"^[0-9A-F]{8}$", description="Stable seller code within the replay")
    origin: str = Field(alias="from")
    to: str
    category: str
    value: float = Field(ge=0, description="Merchandise in BRL, excluding freight")
    days: NonNegativeInt = Field(description="Calendar days from approval to the promised date")
    km: NonNegativeInt | None
    transit: float = Field(gt=0, description="Estimated travel time divided by time available, not a probability")
    time_left: float = Field(gt=0, description="Days from approval through the end of the promised day")
    risk: Probability


class Delivery(Order):
    delay: int = Field(description="Days after the promise. Negative values mean early arrival.")


class RiskFactor(SnapshotRow):
    key: str
    label: str
    unit: Literal["days", "hours", "weekday", "boolean", "km", "BRL", "g", "items"]
    value: float | None = Field(description="Rounded display value. Monday is weekday 0.")
    log_odds: float = Field(description="Signed TreeSHAP contribution after logistic calibration")


class RiskExplanation(SnapshotRow):
    id: str
    risk: Probability
    base_log_odds: float
    history: Literal["route", "destination"]
    factors: list[RiskFactor]


class Counts(SnapshotRow):
    orders: NonNegativeInt
    items: NonNegativeInt
    included: NonNegativeInt
    included_items: NonNegativeInt
    excluded: dict[str, NonNegativeInt]

    @model_validator(mode="after")
    def check_totals(self):
        if self.included + sum(self.excluded.values()) != self.orders:
            raise ValueError("Included and excluded orders must account for the full cohort")
        return self


class Coverage(SnapshotRow):
    source: Counts
    replay: Counts


class Metrics(SnapshotRow):
    train: NonNegativeInt
    calibration: NonNegativeInt
    orders: NonNegativeInt
    late: NonNegativeInt
    auc: Probability
    ap: Probability
    brier: Probability
    predicted_rate: Probability


class Replay(SnapshotRow):
    metrics: Metrics
    coverage: Coverage
    days: dict[date, list[Delivery]]

    @model_validator(mode="after")
    def check_replay(self):
        if not self.days or not all(self.days.values()):
            raise ValueError("Each active date needs at least one order")
        ids = [row.id for batch in self.days.values() for row in batch]
        if len(set(ids)) != len(ids) or len(ids) != self.metrics.orders:
            raise ValueError("Order IDs must be unique and match the reported volume")
        if self.coverage.replay.included != len(ids):
            raise ValueError("Coverage does not match replay volume")
        if sum(o.delay > 0 for batch in self.days.values() for o in batch) != self.metrics.late:
            raise ValueError("Late deliveries do not match the reported count")
        return self


class Day(BaseModel):
    date: date
    eligible: int


class Outcomes(BaseModel):
    late: int = Field(description="Late deliveries among all eligible orders")
    flagged: int = Field(description="Late deliveries among the selected orders")
    delays: dict[str, int] = Field(description="Signed days late, keyed by selected order ID")


class Queue(BaseModel):
    day: date
    policy: Policy
    capacity: int
    eligible: int
    value_brl: float
    orders: list[Order]
    outcomes: Outcomes | None = None


class Comparison(BaseModel):
    start: date
    end: date
    active_days: int
    capacity: int
    slots_used: int
    eligible: int
    late: int
    flagged_by_transit: int
    flagged_by_risk: int
    flagged_by_deadline: int
    expected_at_random: float
