from datetime import date

from .models import Comparison, Delivery, Order, Outcomes, Policy, Queue


def prioritize(batch: list[Delivery], policy: Policy, capacity: int) -> list[Delivery]:
    def priority(order: Delivery):
        score = {"transit": -order.transit, "risk": -order.risk, "deadline": order.days}[policy]
        return score, order.id

    return sorted(batch, key=priority)[:capacity]


def count_late(batch: list[Delivery]) -> int:
    return sum(order.delay > 0 for order in batch)


def queue(day: date, batch: list[Delivery], policy: Policy, capacity: int, reveal: bool) -> Queue:
    chosen = prioritize(batch, policy, capacity)
    outcomes = None
    if reveal:
        outcomes = Outcomes(
            late=count_late(batch),
            flagged=count_late(chosen),
            delays={order.id: order.delay for order in chosen},
        )

    return Queue(
        day=day,
        policy=policy,
        capacity=capacity,
        eligible=len(batch),
        value_brl=sum(round(order.value * 100) for order in chosen) / 100,
        orders=[Order(**order.model_dump(by_alias=True, exclude={"delay"})) for order in chosen],
        outcomes=outcomes,
    )


def compare(days: dict[date, list[Delivery]], capacity: int) -> Comparison:
    slots = eligible = late = risk = deadline = transit = 0
    expected = 0.0
    for batch in days.values():
        available = min(capacity, len(batch))
        actual = count_late(batch)
        slots += available
        eligible += len(batch)
        late += actual
        transit += count_late(prioritize(batch, "transit", capacity))
        risk += count_late(prioritize(batch, "risk", capacity))
        deadline += count_late(prioritize(batch, "deadline", capacity))
        expected += actual * available / len(batch)

    return Comparison(
        start=min(days),
        end=max(days),
        active_days=len(days),
        capacity=capacity,
        slots_used=slots,
        eligible=eligible,
        late=late,
        flagged_by_transit=transit,
        flagged_by_risk=risk,
        flagged_by_deadline=deadline,
        expected_at_random=round(expected, 2),
    )
