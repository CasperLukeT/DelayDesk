# When would a dispatcher have noticed?

[Start on 7 August](https://casperluket.github.io/DelayDesk/#monitor/2018-08-07/SP) and press **Play**. The first alert appears three mornings later. On 10 August, São Paulo had missed **89** deadlines in the previous week against **56.5** expected. Other states missed 37 fewer than forecast. Looking only at Brazil would have hidden the problem.

[![The morning check for 10 August shows a growing gap in São Paulo and a small national difference](https://casperluket.github.io/DelayDesk/monitor.png)](https://casperluket.github.io/DelayDesk/#monitor/2018-08-10/SP)

## What changed?

The forecast barely moved between two consecutive weeks. The share of orders missing their deadlines more than doubled. That is a warning about **calibration**. A predicted delay rate that matched earlier experience can become a poor guide for the next shift. These records alone cannot separate changes in order mix, delivery promises, carrier performance or reporting delays.

| São Paulo check | Deadlines included | Orders due | Forecast rate | Missed rate | Missed | Still open |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 3 August | 27 July – 2 August | 695 | 5.7% | 3.6% | 25 | 20 |
| 10 August | 3–9 August | 962 | 5.9% | 9.3% | 89 | 66 |

The [planner](https://casperluket.github.io/DelayDesk/#planner?to=SP&day=2018-08-07&policy=deadline) groups orders by **approval** date. On 7 August, both queues had 20 slots. The model flagged none of the 71 orders that eventually ran late. The earliest deadline among that day's approvals was 8 August. A team starting work on the 7th could not yet count a single one of those misses.

The monitor groups orders by **promised** date. Its 7 August view covers deadlines from 31 July through 6 August. Among 825 orders to São Paulo it shows 42 misses against 49.4 expected. A later warning can guide follow-up, but it cannot improve a decision already made.

## What should the morning team do?

1. Check for missing delivery scans before escalating. Of the 89 missed promises on 10 August, 23 had already arrived late. Of the 66 still open from that week, [64 started and ended in São Paulo](https://casperluket.github.io/DelayDesk/#monitor/2018-08-10/SP/overdue/SP). Export that route for a carrier check.
2. Review [the separate list due today](https://casperluket.github.io/DelayDesk/#monitor/2018-08-10/SP/today). Another 64 orders to the state were due on 10 August and had no earlier delivery record. Confirm estimated arrival times before contacting customers.
3. Compare future forecasts with the next complete week of outcomes. Keep the two dispatch rules running side by side while investigating the difference. A single alert is too little evidence to retrain the model or estimate savings.

## How the check works

The [dbt model](models/marts/mart_forecast_monitor.sql) builds one row per morning for each destination and one national row. It covers 50 mornings from 8 July to 26 August 2018. Weekends count even when no new deadlines fall on them.

- At the start of day `D`, include approvals and delivery records dated strictly before `D`. Even a delivery later that morning must stay hidden.
- Compare deadlines from `D − 7` through `D − 1`. Sum the original risk scores for those exact orders to get the forecast count. Divide both missed and forecast counts by the same number of orders due.
- Count a miss when the delivery record is absent or the delivery arrived after the promised date. A later arrival clears the order from the open list. The week still includes its missed deadline.
- Keep orders due on `D` out of the comparison. Their separate list includes only earlier approvals still open at the cutoff. The order export contains age at the check and risk at approval. It omits the final arrival and delay.

For this example, a review requires **at least 100 orders due**, **at least 10 more misses than expected** and **at least 50% more misses than forecast**. The volume floor limits noisy comparisons. The other conditions require a gap that is material in both count and proportion. These thresholds are illustrative. A team would set them against investigation capacity and evaluate false alarms on a separate period.

São Paulo met all three conditions from 10 through 21 August. Adjacent checks overlap by six days, so those 12 alerts describe one sustained episode. The national row never crossed the same threshold.

**Limits.** The source gives delivery dates without an ingestion log. We assume each evening's records were available the next morning. The study selected completed, single-seller orders in hindsight. It excludes cancellations and permanently unresolved deliveries, and the window omits orders approved before July. The [model audit](../pipeline/benchmark.md) explains the training cutoffs. The monitor replays the original scores and cannot reconstruct every order a live team would have seen.

## Reproduce the alert

[Build the warehouse](README.md#build-locally) and run this query in PostgreSQL. `BR` already contains all destinations.

```sql
select checked_on, area, due, missed, round(forecast, 1) as expected,
       missed - still_open as received_late, still_open, due_today, needs_review
from delaydesk.mart_forecast_monitor
where area in ('SP', 'BR')
  and checked_on in (date '2018-08-07', date '2018-08-10')
order by checked_on, area;
```

With the database running, refresh the dashboard from the repository root in a UTF-8 shell.

```sh
docker compose --profile warehouse run --rm --no-deps -T warehouse python export_monitor.py > web/public/monitor.json
```

The [React view](../web/src/Monitor.tsx) compares the selected summary with the [open orders reconstructed from the replay](../web/src/monitorData.ts). If the two snapshots disagree, it stops before displaying a work list.
