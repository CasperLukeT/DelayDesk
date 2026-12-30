# Reproduce the dispatch results in SQL

How many late deliveries did each policy flag in July and August? This PostgreSQL project answers the question from the same scored orders as the dashboard. The compact [replay](../web/public/replay.json) is enough to build the warehouse. Training the model is a separate step.

## Build locally

Run these commands from the repository root with Docker Compose and Python 3.10+. [The launcher](../delaydesk.py) creates a local `.env` for the shared database if needed. If you already have this file, set `DELAYDESK_DB_PASSWORD` in it. Keep the same password when using search or the assistant.

```sh
python delaydesk.py warehouse
docker compose --profile warehouse exec postgres psql -U delaydesk -d delaydesk
```

The first command starts PostgreSQL 17 on the internal Compose network, loads the snapshot and runs dbt. It compares the segment and forecast reports with the published JSON files and leaves both files untouched. The second command opens a SQL prompt. Try the [monthly report](policy_report.sql) or the [budget comparison](budget_report.sql). The [budget walkthrough](budget.md) explains how to change the upgrade fee, the assumed loss and the share of delays prevented.

To find destinations where more orders arrived late than the model expected, run the following query.

```sql
select
    segment as state,
    sum(orders) as orders,
    sum(late_orders) as late,
    round(sum(expected_late), 1) as forecast,
    round(sum(late_orders - expected_late), 1) as gap
from delaydesk.mart_segment_daily
where segment_type = 'destination'
group by segment
having sum(orders) >= 100
   and sum(late_orders) > sum(expected_late)
order by gap desc;
```

São Paulo (SP) was the only state with at least 100 orders where delays exceeded the forecast. Of 5,646 orders, 383 arrived late against a forecast of 319.0. That gap warrants a closer look at delivery promises, route mix and timing. It does not identify a cause.

Exit with `\q`. When no other service needs the database, run `docker compose --profile warehouse stop postgres` to stop it and retain its volume.

## Did the same orders make both queues?

Run [policy_overlap.sql](policy_overlap.sql) to match the [Performance view](https://casperluket.github.io/DelayDesk/#performance). Each rule ranks a whole day across Brazil. The query then keeps late deliveries and splits them by destination. Change `values (20)` to try another daily limit.

| Destination | Risk only | Both | Deadline only | Neither | All late |
| --- | ---: | ---: | ---: | ---: | ---: |
| São Paulo state | 16 | 6 | 95 | 266 | 383 |
| Other states | 51 | 3 | 9 | 153 | 216 |
| Brazil | 67 | 9 | 104 | 419 | 599 |

Read across a row to account for every late order once. Add **Both** to either exclusive count to recover that queue's total. The two rules share just nine late orders. Combining their picks would exceed the daily limit.

In July the deadline rule led by 13 in São Paulo while risk led by 35 elsewhere. In August those margins were 66 and 7. The national lead changed hands even though the same rule stayed ahead in each region. Splitting capacity by destination would be a different policy and would need a separate evaluation.

## What one row represents

| Table in `delaydesk` | Grain | What to use it for |
| --- | --- | --- |
| [fct_dispatch](models/marts/fct_dispatch.sql) | One order | Recreate both queues using only approval fields. Ties use the order code. |
| [mart_daily_policy](models/marts/mart_daily_policy.sql) | Approval date and daily capacity | Compare queues at any limit from 1 to 50. Select one capacity before summing. |
| [mart_segment_daily](models/marts/mart_segment_daily.sql) | Approval date, dimension and segment | Choose one of seller, category or destination. Each order appears once per dimension. |
| [mart_forecast_monitor](models/marts/mart_forecast_monitor.sql) | Morning and destination | [Replay the forecast alert](monitor.md) using only earlier delivery records. BR is the national total. |
| [mart_seller_history](models/marts/mart_seller_history.sql) | Active seller and approval date | Inspect prior deliveries within this replay. A seller can start with zero history. |

[The loader](load.py) copies approvals and outcomes into separate tables in `delaydesk_raw`. It reconciles counts, merchandise and risk totals before committing the replacement. A failed load rolls back. The default dashboard runs independently, including while the warehouse is rebuilding.

**Timing matters.** The daily queues are ranked before outcomes are joined. The seller history counts only deliveries completed before the approval date because the snapshot omits times of day. The model uses a longer history and the original timestamps during [feature preparation](../pipeline/data.py). The segment and policy reports look back at the completed cohort.

## Refresh the dashboard breakdown

If you change the replay or SQL, run this command from the repository root. It rebuilds the warehouse and updates `web/public/segments.json` and [the forecast monitor](monitor.md) only after both exports succeed. Rebuild any running planner image to include the new reports.

```sh
python delaydesk.py warehouse --write
```

[The query](segment_report.sql) counts each dimension’s groups before excluding groups below 30 orders. This stops a handful of shipments from dominating the late-rate ranking. It also limits coverage. At 30 orders, 82 of 1,577 sellers qualify, representing 41.4% of all orders. The cutoff is a display rule. It does not establish statistical significance.

[Segments](https://casperluket.github.io/DelayDesk/#segments) reads these aggregates and applies the selected volume threshold across the full replay. Monthly rates need 30 orders in that month. For a selected group, the app uses the order snapshot to find the origin or destination state with the most late orders among states with at least 30 orders in the group. The CSV includes all late orders in that group.

[![The segment report shows the July and August late rates alongside order volume and forecast delays](https://casperluket.github.io/DelayDesk/segments.png?v=4)](https://casperluket.github.io/DelayDesk/#segments)
