# Which deliveries need a check this morning?

[Open the demo](https://casperluket.github.io/DelayDesk/) · [Inspect the daily lists](https://casperluket.github.io/DelayDesk/#checks) · [See the calculation](mornings.py) · [Rebuild the results](../README.md#rebuild-the-dataset)

On 7 August at 9 am, order **7AE102BF** was due the next day and had no recorded carrier pickup. With 20 checks available, the model put it first. Sorting by date alone missed it. The shipment reached the customer on 13 August.

## What changes with the workload?

Each number counts distinct late deliveries flagged before the promised day. The comparison covers 57 mornings, from 1 July to 26 August 2018. Each method starts with the same orders and independently removes parcels it has already checked.

| Daily limit | Checks per method | Earliest deadline | Deadline with pickup tie-break | DelayDesk |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 285 | 106 | 147 | **162** |
| 10 | 570 | 177 | 231 | **265** |
| 20 | 1,130 | 296 | 360 | **378** |
| 30 | 1,690 | 401 | 454 | **459** |
| 50 | 2,810 | 556 | **588** | 532 |

At **20 checks per day**, the model caught 63.1% of the 599 late deliveries. Of its 1,130 flags, 378 were late (33.5%) and 752 arrived on time. Checking by deadline alone caught 49.4% of delays. The extra pickup rule narrowed the gap from 82 to **18**.

Lead time matters if the team needs a few days to act. The model found 204 late orders at least three calendar days ahead, versus 107 for the pickup rule and 92 for deadlines alone. The three methods gave a median of three, one and two days of warning respectively among the late parcels each selected.

At 50 checks, the pickup rule catches more delays in total. The model still gives more warnings at least three days ahead (345 vs 292). The team should decide which measure matters before running a pilot.

## Reconstructing 9 am

1. Start with approvals in the study period. At 9 am each day, include only orders approved before that moment, still open and due tomorrow or later. A recorded delivery closes the order. The first morning has only ten eligible orders.
2. Count a carrier pickup only if its timestamp is at or after approval and strictly before that morning’s check. A missing scan means there is no record yet. The parcel may already have moved.
3. Rank the available orders. The first rule sorts by due date. The second does the same but puts missing pickups first within each deadline. The model puts the highest risk scores first. All remaining ties use the same order code.
4. Take up to the daily limit. Remove each selection from that method’s future lists. Only then count late arrivals by comparing the recorded delivery date with the promise. Same-day arrival counts as on time.

The [source query](orders.sql) keeps one row per order. The [morning lists](../web/public/mornings/) record the state, days to deadline, pickup status at the time and eventual days late. The 20-check list for 7 August includes 15 late deliveries. It is an example of a busy day, not the average hit rate.

## Model and time boundaries

The training set uses orders approved before June with a valid delivery timestamp and a deadline before 1 July. The [XGBoost classifier](mornings.py) uses 931,787 historical order-mornings. It is fitted once and remains fixed through July and August.

Inputs include the time remaining, days since approval, pickup status, elapsed time with the carrier, product and shipping attributes, and [recent trip times](data.py). The travel histories include only receipts strictly before each order’s approval. The model never sees the final delivery time or a future pickup as an input. An order can contribute multiple training mornings, so longer journeys have more weight.

Across 89,996 eligible order-mornings, ROC AUC is 0.805 and average precision is 38.2%. Those scores describe repeated snapshots. The table above measures the actual daily selection with no repeat checks. Scores are used for ranking only.

### Does the result hold in earlier months?

Each two-month period starts with a fresh model, fitted with the same settings. Training requires approval before the preceding month and both the promised date and delivery before the period begins. The date windows have separate queues. Training histories overlap.

| Period, 2018 | Checks at 20 per day | Deadline | Deadline with pickup | DelayDesk |
| --- | ---: | ---: | ---: | ---: |
| January and February | 1,164 | 414 | 414 | 417 |
| March and April | 1,220 | 746 | 751 | 803 |
| May and June | 1,220 | 325 | 330 | 364 |
| July to 26 August | 1,130 | 296 | 360 | 378 |

The margin over the pickup rule ranges from three to 52. Even within the last period, July’s checks favoured the model (103 vs 70) and August’s favoured the pickup rule (290 vs 275). These are retrospective comparisons on one archive. The original dispatch outcomes were already known when this study was designed.

## What might change on a live shift?

The main replay uses 12,171 completed single-seller orders. Of those, 12,072 were open for at least one check. The replay starts without a backlog and stops on 26 August, even if an order remains active. A live shift would inherit older orders and might receive scan updates late.

To test the effect of knowing completion status in hindsight, we also admitted orders with no reliable delivery outcome. At 20 checks per day, the results were as follows.

| Method | Confirmed late | Outcome unknown |
| --- | ---: | ---: |
| Deadline | 259 | 134 |
| Deadline with pickup | 315 | 166 |
| DelayDesk | 328 | 184 |

The unknowns consume capacity. Their outcomes could change the ordering. The archive has no reliable timeline of cancellations or edits to promised dates. A team would need a prospective comparison to measure whether a call actually reduced delays.

## What if we have to choose at approval?

The [original dispatch study](benchmark.md) ranks a newly approved batch once, before the morning updates. At 20 express spots a day, the original classifier caught 76 delays and earliest deadline caught 113. Both filled 1,069 spots over 55 approval days.

We also tried predicting travel time with XGBoost. The target was the log of days in transit plus half a day. We ranked by the exponentiated estimate divided by the remaining time plus the same half day. That caught **123** delays. A simple ratio of median route time to remaining time caught **130**. Both use the same daily budget. The time model was fitted on approvals before June with deliveries observed before July.

These approval results concern a different decision from the morning checks. A support team can use updates that a dispatcher choosing express shipping did not yet have.

[Summary data](../web/public/mornings.json) · [Olist dataset and licence](../README.md#data-credits)
