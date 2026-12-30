# <img src="web/src/mark.svg" width="28" height="28" alt=""> DelayDesk

**Which deliveries need a call before it’s too late?**

With 20 checks a day, DelayDesk flagged **405 of 599 late deliveries** before the promised day. Checking the nearest deadlines first flagged **296**. That’s **109 more warnings** for the same amount of work.

[**Live demo**](https://casperluket.github.io/DelayDesk/) · [**Full report & analysis**](https://casperluket.github.io/DelayDesk/#report) · [Follow one parcel](https://casperluket.github.io/DelayDesk/#example) · [Check the numbers](pipeline/mornings.md) · [Run locally](#run-locally)

<a href="https://casperluket.github.io/DelayDesk/">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/start-mobile.png?v=7">
    <img src="https://casperluket.github.io/DelayDesk/start.png?v=7" alt="DelayDesk spotted 405 late orders, compared with 296 by due date. Change the daily limit or open the full report.">
  </picture>
</a>

## What did the team know?

A parcel in São Paulo was due on 8 August. On the morning of the 6th, the courier still hadn’t recorded a pickup. DelayDesk flagged the order. The deadline list missed it. It arrived on the 13th, five days late.

We replayed 57 mornings using 12,171 real orders from Olist, a Brazilian marketplace. Each method checked 1,130 different parcels. A team could use the warning to contact the seller. The records don’t tell us whether that would have prevented the delay.

| How the team chooses | Late deliveries spotted | Spotted at least three days early |
| --- | ---: | ---: |
| Earliest deadline first | 296 | 92 |
| Same deadline? Check missing pickups first | 360 | 107 |
| First model | 378 | **204** |
| DelayDesk | **405** | 174 |

**When should the team act?** Giving urgent parcels more weight found 27 additional delays, at the cost of 30 fewer warnings with three days to act. At 50 checks a day the pickup rule nearly caught up, with 588 delays against 590. [Explore the daily lists](https://casperluket.github.io/DelayDesk/#checks) or [compare the earlier months and incomplete records](pipeline/mornings.md).

## Why check again after checkout?

At checkout, a dispatcher must decide which orders deserve faster shipping before there are any courier updates. The [travel time model](pipeline/transit.py) combines two trip forecasts with recent route history. It puts orders first when the trip looks long compared with the time left. A support team can check again after a courier scan.

[Dispatch planner](https://casperluket.github.io/DelayDesk/#planner) · [One order explained](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20) · [Original risk model study (PDF)](https://casperluket.github.io/DelayDesk/dispatch-brief.pdf)

## What changed in August?

At approval, **travel time flagged 155 late orders**, compared with **113** for the earliest deadlines and **76** for the original risk model. Each method used 1,069 express spots across 55 days. Travel time and earliest deadline had 68 late orders in common.

| Late orders flagged at 20 spots a day | July | 1–26 August |
| --- | ---: | ---: |
| Travel time | **57** | **98** |
| Earliest deadline | 27 | 86 |
| Original risk model | 49 | 27 |
| All late deliveries | 193 | 406 |

In São Paulo, deadlines outperformed travel time by 19 orders. In the rest of Brazil, travel time led by 61. The [model audit](pipeline/benchmark.md) includes all 50 capacities, alternative tie breaks and orders with uncertain outcomes.

**Try a day when deadlines did better.** Open [7 August in São Paulo](https://casperluket.github.io/DelayDesk/#planner?to=SP&day=2018-08-07&policy=deadline), select **Reveal outcomes**, then **Review 48 missed**. Switch to **Travel time** and see how many spots went to the state.

<a href="https://casperluket.github.io/DelayDesk/#performance/overlap">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/overlap-mobile.png?v=7">
    <img src="https://casperluket.github.io/DelayDesk/overlap.png?v=7" alt="Explore 599 late deliveries. Both rules flagged 68, travel time alone flagged 87, deadline alone flagged 45 and both missed 399.">
  </picture>
</a>

[Switch months and export the ranks](https://casperluket.github.io/DelayDesk/#performance/overlap) · [Monthly totals in SQL](warehouse/policy_report.sql) · [Overlap by destination](warehouse/policy_overlap.sql)

A different model did better than the deadline rule in [all six earlier months](pipeline/benchmark.md#would-the-same-choice-have-worked-earlier). [Check how the comparison changes](https://casperluket.github.io/DelayDesk/#audit) when the team has incomplete delivery records.

## Where would you investigate first?

Start with [shipments within São Paulo](https://casperluket.github.io/DelayDesk/#segments). Of 383 late deliveries to the state, 339 originated there. The late rate for all deliveries to São Paulo climbed from 3.4% to 9.6%. Elsewhere it rose from 3.1% to 3.5%. The records alone cannot identify the cause.

[Replay the morning of 7 August](https://casperluket.github.io/DelayDesk/#monitor/2018-08-07/SP) and press **Play**. The first alert appears on 10 August. São Paulo missed 89 deadlines in the prior week against 56.5 expected. [The national forecast hid the gap](warehouse/monitor.md).

## Would faster shipping pay for itself?

Suppose an upgrade costs R$ 4, a delay costs R$ 80 and faster shipping prevents half of delays. The [budget simulator](https://casperluket.github.io/DelayDesk/#budget) estimates a **R$ 1,924 surplus** for travel time and **R$ 244** for earliest deadline using the recorded delays. Travel time breaks even if upgrades prevent 34.5% of its selected delays.

These are [scenario estimates](warehouse/budget.md). Measuring actual savings requires a [controlled pilot](https://casperluket.github.io/DelayDesk/#playbook/DD-07).

## How it works

- [SQL](pipeline/orders.sql) combines item lines. [Python, pandas and NumPy](pipeline/data.py) build route and seller histories using deliveries recorded before approval.
- [The morning model](pipeline/mornings.py) reconstructs the orders still open at 9 am and combines a delay classifier, an estimate of remaining travel time and urgency.
- [XGBoost and scikit-learn](pipeline/model.py) estimate risk. [SHAP](pipeline/explanations.md) explains why one order ranked third by deadline and 112th by risk.
- [PostgreSQL and dbt](warehouse/) reconstruct all three rankings. [React and TypeScript](web/src) run the replay in the browser. [FastAPI](api/main.py) serves the same history locally.
- The [RAG assistant](playbook/answers.md) retrieves playbook notes with [BM25 and MiniLM](playbook/search.md). Compare [a cited answer](https://casperluket.github.io/DelayDesk/#assistant/august) with [a question the evidence cannot answer](https://casperluket.github.io/DelayDesk/#assistant/savings). The demo includes nine saved Qwen3 answers. Ask your own questions locally with pgvector and Ollama.

We compared candidate methods after seeing these historical results. The checkout replay ranks a full day at once. Of 12,661 approvals, [490 were excluded](docs/README.md#which-orders-counted). Selecting completed deliveries in hindsight can bias the results.

## Run locally

From the repository root, start the planner and API with Docker Compose. The replay is included.

```sh
docker compose up --build --wait
```

Open [morning checks](http://127.0.0.1:8000/), [the planner](http://127.0.0.1:8000/#planner) or [the API docs](http://127.0.0.1:8000/docs). Stop with `docker compose down`.

[Run the warehouse, semantic search or local LLM](docs/running.md#optional-services) · [Try the API](docs/running.md#explore-the-api) · [Develop without Docker](docs/running.md#run-the-web-app-or-api-separately)

## Rebuild the dataset

With [Python 3.12 and the pipeline dependencies](docs/running.md#rebuild-the-dataset), run the [reproduction script](pipeline/reproduce.py) to check the published results without changing them.

```sh
python pipeline/reproduce.py data/raw/olist.zip --download
```

It verifies [seven input files](pipeline/source.lock.json), refits the models and prints the monthly comparison. It compares the morning lists, approval scores, explanations and model audit with all ten published files.

## Data credits

The replay adapts the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The derived data keeps the same licence. Changes include filtering, aggregation, replacement of order and seller IDs, feature engineering and model scores. The original CSVs are excluded.

[State boundaries](web/src/brazil.json) adapted from [Natural Earth](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/) with [this script](pipeline/map.py) · [Search model credits](web/public/search-licenses.txt)
