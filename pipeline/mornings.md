# Which deliveries need a check this morning?

[Open the demo](https://casperluket.github.io/DelayDesk/) · [Inspect the daily lists](https://casperluket.github.io/DelayDesk/#checks) · [See the calculation](mornings.py) · [Rebuild the results](../README.md#rebuild-the-dataset)

On 6 August at 9 am, order **7AE102BF** was due in two days. The courier had yet to record a pickup. With 20 checks available, the model ranked it eighth. The deadline list missed it. It arrived on 13 August, five days late.

## What changes with the workload?

Each number counts distinct late deliveries flagged before the promised day. The comparison covers 57 mornings, from 1 July to 26 August 2018. Each method starts with the same orders and independently removes parcels it has already checked.

| Daily limit | Checks per method | Earliest deadline | Deadline with pickup | First model | DelayDesk |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 285 | 106 | 147 | 162 | **168** |
| 10 | 570 | 177 | 231 | 265 | **274** |
| 20 | 1,130 | 296 | 360 | 378 | **405** |
| 30 | 1,690 | 401 | 454 | 459 | **496** |
| 50 | 2,810 | 556 | 588 | 532 | **590** |

At **20 checks a day**, DelayDesk found 67.6% of the 599 late deliveries. Of its 1,130 flags, 405 were late (35.8%) and 725 arrived on time. Sorting by deadline found 49.4% of delays. The pickup rule closed much of the gap but still missed 45 more than DelayDesk.

**There is a trade-off.** Prioritising urgent parcels found 27 more delays than the first model. It also gave fewer warnings with at least three days to act, 174 versus 204. The pickup rule gave 107 such warnings and sorting by deadline gave 92. A team needing three days to intervene might keep the earlier model. With 50 checks, the lead over the pickup rule shrank to two deliveries.

## Reconstructing 9 am

1. Start with approvals in the study period. At 9 am each day, include only orders approved before that moment, still open and due tomorrow or later. A recorded delivery closes the order. The first morning has only ten eligible orders.
2. Count a carrier pickup only if its timestamp is at or after approval and strictly before that morning’s check. A missing scan means there is no record yet. The parcel may already have moved.
3. Rank the available orders. The first rule sorts by due date. The second does the same but puts missing pickups first within each deadline. DelayDesk ranks by the urgency score below. All remaining ties use the same order code.
4. Take up to the daily limit. Remove each selection from that method’s future lists. Only then count late arrivals by comparing the recorded delivery date with the promise. Same-day arrival counts as on time.

The [source query](orders.sql) keeps one row per order. The [morning lists](../web/public/mornings/) record the state, days to deadline, pickup status at the time and eventual days late. The 20-check list for 6 August includes eight late deliveries. It is an example of a busy day, not the average hit rate.

## Model and time boundaries

The training set uses orders approved before June with a valid delivery timestamp and a deadline before 1 July. Two [XGBoost models](mornings.py) learn from 931,787 historical order-mornings. Both remain fixed through July and August.

The classifier estimates the chance of a late arrival. A second model estimates how much longer the parcel will take, without seeing the promised date, window length or their derived ratios. It learns the log of remaining days plus half a day. At 9 am the team has 15 hours left today and all days through the deadline.

For a parcel due in *d* days, divide the estimated remaining trip plus half a day by *d + 15/24 + 0.5*. Multiply that ratio by the late score and divide by *(1 + d)²* to prioritise urgent trips. This ranking accounts for the fact that a parcel due later can be checked tomorrow. The same formula applies at every workload. The score is a priority index, not a probability.

Inputs include the time remaining, days since approval, pickup status, elapsed time with the carrier, product and shipping attributes, and [recent trip times](data.py). The travel histories include only receipts strictly before each order’s approval. The model never sees the final delivery time or a future pickup as an input. An order can contribute multiple training mornings, so longer journeys have more weight.

Across 89,996 eligible order-mornings, the ranking has ROC AUC 0.827 and average precision 36.4%. For the first classifier those were 0.805 and 38.2%. These metrics count repeated snapshots. The daily selection above counts each flagged parcel once.

### Does the result hold in earlier months?

Each row starts a fresh two-month replay. Both models learn from orders approved before the preceding month with deliveries recorded before the start. The morning models also require a past deadline. The final row ends on 26 August. Counts at checkout use a separate allowance of 20 express spots per approval day.

| Start | Checks per rule | Deadline | Pickup | First model | DelayDesk | Checkout deadline | Checkout travel time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2017-07 | 1,240 | 160 | 159 | 161 | 166 | 40 | 78 |
| 2017-09 | 1,220 | 252 | 252 | 269 | 267 | 54 | 137 |
| 2017-11 | 1,220 | 551 | 561 | 579 | 587 | 66 | 228 |
| 2018-01 | 1,164 | 414 | 414 | 417 | 425 | 51 | 282 |
| 2018-03 | 1,220 | 746 | 751 | 803 | 848 | 41 | 390 |
| 2018-05 | 1,220 | 325 | 330 | 364 | 376 | 42 | 116 |
| 2018-07 | 1,130 | 296 | 360 | 378 | 405 | 113 | 155 |

These are retrospective comparisons. We saw July and August outcomes when comparing candidate rankings, including the urgency weight. The 2017 periods were replayed after fixing the formula. Training histories overlap. Some periods had a narrow margin, and the previous model beat the new ranking by two in September and October 2017. A prospective trial would be needed before relying on these gains.

## What might change on a live shift?

The main replay uses 12,171 completed single-seller orders. Of those, 12,072 were open for at least one check. The replay starts without a backlog and stops on 26 August, even if an order remains active. A live shift would inherit older orders and might receive scan updates late.

To test the effect of knowing completion status in hindsight, we also admitted orders with no reliable delivery outcome. At 20 checks per day, the results were as follows.

| Method | Confirmed late | Outcome unknown |
| --- | ---: | ---: |
| Deadline | 259 | 134 |
| Deadline with pickup | 315 | 166 |
| DelayDesk | 351 | 184 |

The unknowns consume capacity. Their outcomes could change the ordering. The archive has no reliable timeline of cancellations or edits to promised dates. A team would need a prospective comparison to measure whether a call actually reduced delays.

## What if we have to choose at approval?

The [checkout study](benchmark.md) ranks a newly approved batch before courier updates. At 20 express spots per day, the [travel time ensemble](transit.py) caught 155 late orders against 113 by deadline and 76 with the original risk model. A single time regressor caught 123. A simple median route time divided by time left caught 130. Each method had 1,069 spots over 55 approval days.

[Summary data](../web/public/mornings.json) · [Olist dataset and licence](../README.md#data-credits)
