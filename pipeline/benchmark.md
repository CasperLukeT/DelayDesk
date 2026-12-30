# Is there a better way to choose express shipments?

[Open the audit](https://casperluket.github.io/DelayDesk/#audit) · [See the calculations](benchmark.py) · [Rebuild the results](../README.md#rebuild-the-dataset)

At 20 slots a day, the travel time ranking caught **155** late deliveries across July and August. Earliest deadline caught **113**. Even the most favourable ordering of tied deadlines would have caught 140. This is a retrospective ranking comparison. The deliveries were never reassigned.

Each column below counts selected orders that arrived after their promised date. Every rule filled the same number of slots. A flagged delivery is an opportunity to investigate. The data cannot tell us whether an upgrade would have helped.

| Approval dates in 2018 | Slots used | Late orders | Travel time | Deadline | Original risk | XGBoost refit | Logistic |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1–31 July | 569 | 193 | **57** | 27 | 49 | 47 | 46 |
| 1–26 August | 500 | 406 | **98** | 86 | 27 | 32 | 35 |
| Both periods | 1,069 | 599 | **155** | 113 | 76 | 79 | 81 |

The travel time ranking flagged a delay in **14.5%** of its slots and found **25.9%** of all late deliveries. The deadline rule flagged a delay in **10.6%** of its slots (113 / 1,069, precision). It caught **18.9%** of all late deliveries (113 / 599, recall). The [interactive report](https://casperluket.github.io/DelayDesk/#audit) and CSV cover daily limits from 1 to 50. Counts are pooled across days. Random selection would catch 47.1 delays on average at the 20-order limit, summing each day’s late rate times its filled slots.

[![Model audit comparing the queues at 20 slots, the range for tied deadlines and the observed late rate by risk band](https://casperluket.github.io/DelayDesk/audit.png?v=7)](https://casperluket.github.io/DelayDesk/#audit)

## How travel time works

The [ensemble](transit.py) uses 76,804 orders approved before June and delivered before July. It learns the log of days from approval to receipt plus half a day. Two sets of 150 boosted trees estimate a typical trip and a slower trip at the 80th percentile. We reverse the log transform, remove the half day and take the geometric mean of those estimates and the median of recent trips on the route. Sparse routes fall back to destination, origin and finally the median training history.

Divide the combined trip length by the exact time from approval to the end of the promised day. Larger ratios go first. **1.5×** means the estimate takes one and a half times the time available. Only the original classifier estimates the probability shown in the planner. The budget simulator can apply those probabilities to any selection.

At 20 slots a day, a single log-time model flagged 123 late deliveries and the median route time ratio flagged 130. The ensemble flagged 155. Over the **whole period**, it beat earliest deadline at each limit from 1 to 50. For August alone, it won at 24 limits, tied at one and lost at 25. Destination and workload still matter.

## What was known at the time?

We keep the original risk scores so readers can compare the first classifier with the travel time ranking. The original study used orders that eventually reached the customer. Even when the deadline had passed, the team could still be waiting to learn whether the order would ever arrive.

The audit repeats the fit with delivery timestamps available at each cutoff. The same [calendar windows and tree settings](model.py) apply to both runs.

| Stage | Approvals | Deadline and delivery before | Original rows | Still in transit or unresolved at cutoff | Added records | Refit rows |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Fit | Before 1 April | 1 May | 63,352 | 196 | 6 | 63,162 |
| Calibrate | 1–31 May | 1 July | 6,327 | 13 | 0 | 6,314 |

The original run applied the deadline cutoff. The refit also requires a valid delivery timestamp before the cutoff and ignores final status. Six training orders have a delivery timestamp and a cancelled status. The refit includes those timestamps. Restricting the data to observed deliveries can still underrepresent very slow orders.

For each approval, [transit history](data.py) uses the last 100 deliveries strictly before that instant. A state pair needs 12 records, with a fallback to the destination state. A seller needs five. History can update during the replay as earlier orders arrive. Both fitted models and their calibration stay fixed from 1 July through 26 August. The source has no history of edits to product attributes, postal data or promised dates. We assume those fields reflect the information at approval.

## A model you can check by hand

Logistic regression uses the same observed deliveries and calibration dates as the refit. It takes three inputs in days. Missing transit histories use training medians of 10.47 days for the route and 10.11 for the seller. After calibration, the rounded equation is

```text
z = -3.319944 - 0.059350 × days until promised delivery
              + 0.124742 × typical route transit
              + 0.061865 × typical seller transit

probability of delay = 1 / (1 + exp(-z))
```

Holding the other inputs fixed, one extra day of typical route transit raises estimated odds of delay by 13.3%. That is an association in this sample. It cannot predict how changing a delivery promise would affect behaviour.

| Model | ROC AUC | Average precision | Brier score | Mean forecast | Actual late rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| Planner | 0.642 | 7.7% | 0.0472 | 6.5% | 4.9% |
| XGBoost refit | 0.642 | 7.9% | 0.0471 | 6.3% | 4.9% |
| Logistic regression | 0.697 | 8.8% | 0.0463 | 6.1% | 4.9% |

ROC AUC measures how often a late order scores above an on-time one, giving half credit for ties. Average precision weights precision by the increase in recall as the threshold falls. Both assess ranking over all orders. The Brier score averages squared probability errors, so lower is better. A dispatch team also needs precision in the few slots it can actually use each day.

[Look at August](https://casperluket.github.io/DelayDesk/#audit/august). The original risk model expected about 403 delays and 406 occurred. Yet among the 220 orders with a risk score of at least 15%, it expected about 45 delays and only 10 occurred. An accurate total can hide a poor spending decision.

## How sensitive is the result?

**Equal deadlines.** Display codes break ties in the planner. On 50 of 55 days, multiple orders competed for the last slot at the same deadline. For each day, keep every earlier deadline and count the fewest and most late deliveries that can fit in the remaining tied slots. Summing those extremes gives **87 to 140** delays. Choosing uniformly within those ties gives 117.2 in expectation. The extremes describe possible orderings of the recorded outcomes. They carry no probability guarantee.

**Incomplete outcomes.** Of 12,661 approvals, 12,422 had one seller and enough information to rank at approval. This adds 251 orders to the completed-delivery replay. Among those, 217 lack a completed status, 31 have a delivery before approval and three lack a delivery timestamp. They consume slots and remain unclassified. The planner snapshot has scores only for its original cohort.

| Wider queue at 20 per day | Known late | Unknown outcome |
| --- | ---: | ---: |
| Travel time | 148 | 45 |
| Earliest deadline | 111 | 45 |
| XGBoost refit | 78 | 21 |
| Logistic regression | 79 | 31 |

**Timing.** We score orders at approval and rank the entire day together. A real dispatcher would need a defined pickup time and the list of orders still available then. In the replay, 27 orders arrived on the day of approval.

## Would the same choice have worked earlier?

We fitted the two risk models separately for each month from January through June 2018. Training uses approvals up to the start of the preceding three-month window. The middle month of those three supplies calibration orders. For example, the June comparison uses approvals through February, fits on 1 April, calibrates on April orders observed before 1 June and scores June.

Travel time uses the same one-month gap before each monthly replay and does not require a separate calibration window. The [two-month replays](mornings.md#does-the-result-hold-in-earlier-months) reset less often.

| Month in 2018 | Orders | Late | Slots | Travel time | Deadline | XGBoost refit | Logistic |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| January | 6,890 | 397 | 605 | **96** | 26 | 76 | 77 |
| February | 6,483 | 889 | 560 | **207** | 25 | 173 | 187 |
| March | 6,996 | 1,356 | 620 | **283** | 27 | 223 | 250 |
| April | 6,500 | 306 | 540 | **110** | 14 | 83 | 88 |
| May | 6,827 | 453 | 620 | **91** | 33 | 86 | 84 |
| June | 5,989 | 71 | 600 | **27** | 9 | 22 | 22 |

These are retrospective comparisons on one archive. The training histories overlap and the original July and August results were already known when this audit was designed. The comparison keeps the original tree settings and uses no July or August labels for fitting or calibration. Before rolling out a rule, record the competing queues prospectively and [measure the effect of faster shipping](https://casperluket.github.io/DelayDesk/#playbook/DD-07).

The [aggregated results](../web/public/benchmark.json) use the same [Olist data and terms](../README.md#data-credits) as the planner. Run `python pipeline/benchmark.py data/raw/olist.zip --check` to compare a local rebuild with the published file.
