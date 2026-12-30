"""Look up one score without loading the training stack in FastAPI."""

import json
import math
from pathlib import Path

from .models import Replay, RiskExplanation, RiskFactor


class ExplanationIndex:
    def __init__(self, directory: Path, replay: Replay):
        self.rows = {}
        for path in directory.glob("*.json"):
            block = json.loads(path.read_bytes())
            base, fields = block["baseLogOdds"], block["fields"]
            for code, row in block["orders"].items():
                if code in self.rows:
                    raise ValueError(f"Duplicate explanation for {code}")
                self.rows[code] = base, fields, row

        self.scores = {order.id: order.risk for batch in replay.days.values() for order in batch}
        if self.rows.keys() != self.scores.keys():
            raise ValueError("Explanation IDs differ from the planner")
        for code, (base, fields, row) in self.rows.items():
            if not len(fields) == len(row["values"]) == len(row["logOdds"]):
                raise ValueError(f"Missing features for {code}")
            risk = 1 / (1 + math.exp(-(base + sum(row["logOdds"]))))
            if not math.isclose(risk, self.scores[code], abs_tol=1e-6):
                raise ValueError(f"Explanation does not match the risk for {code}")

    def get(self, code: str) -> RiskExplanation | None:
        if code not in self.rows:
            return None
        base, fields, row = self.rows[code]
        return RiskExplanation(
            id=code, risk=self.scores[code], baseLogOdds=base, history=row["history"],
            factors=[
                RiskFactor(**field, value=value, logOdds=effect)
                for field, value, effect in zip(fields, row["values"], row["logOdds"], strict=True)
            ],
        )
