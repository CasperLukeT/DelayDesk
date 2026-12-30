# Reproduce the dispatch results in SQL

How many late deliveries did each policy flag in July and August? This PostgreSQL project answers the question from the same scored orders as the dashboard. The compact [replay](../web/public/replay.json) is enough to build the warehouse. Training the model is a separate step.

## Build locally

In the repository root, add `DELAYDESK_DB_PASSWORD` to a local `.env` file and set it to a new password. Git ignores this file. Keep the password for as long as you keep the database volume.

```sh
docker compose --profile warehouse run --rm --build warehouse
docker compose --profile warehouse exec postgres psql -U delaydesk -d delaydesk
```

The first command starts PostgreSQL 17 on the internal Compose network, loads the snapshot and runs dbt. The second opens a SQL prompt. Try the [monthly report](policy_report.sql) or look for destinations where more orders arrived late than the model expected.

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

Exit with `\q`. Run `docker compose --profile warehouse stop postgres` to stop the database and retain its volume.

## What one row represents

| Table in `delaydesk` | Grain | What to use it for |
| --- | --- | --- |
| [fct_dispatch](models/marts/fct_dispatch.sql) | One order | Recreate both queues using only approval fields. Ties use the order code. |
| [mart_daily_policy](models/marts/mart_daily_policy.sql) | Approval date and daily capacity | Compare queues at any limit from 1 to 50. Select one capacity before summing. |
| [mart_segment_daily](models/marts/mart_segment_daily.sql) | Approval date, dimension and segment | Choose one of seller, category or destination. Each order appears once per dimension. |
| [mart_seller_history](models/marts/mart_seller_history.sql) | Active seller and approval date | Inspect prior deliveries within this replay. A seller can start with zero history. |

[The loader](load.py) copies approvals and outcomes into separate tables in `delaydesk_raw`. It reconciles counts, merchandise and risk totals before committing the replacement. A failed load rolls back. The default dashboard runs independently, including while the warehouse is rebuilding.

**Timing matters.** The daily queues are ranked before outcomes are joined. The seller history counts only deliveries completed before the approval date because the snapshot omits times of day. The model uses a longer history and the original timestamps during [feature preparation](../pipeline/data.py). The segment and policy reports look back at the completed cohort.
