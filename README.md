# <img src="web/src/mark.svg" width="28" height="28" alt=""> DelayDesk

**326 orders came in. You can fast-track 20. Which ones do you pick?**

[**Open the live planner**](https://casperluket.github.io/DelayDesk/) · [Follow one order](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20) · [Dispatch assistant](https://casperluket.github.io/DelayDesk/#assistant/august) · [Architecture](docs/) · [Run locally](#run-locally)

DelayDesk replays 12,171 orders from Olist, a Brazilian marketplace. At 20 slots a day, the earliest-deadline rule flagged **113 late deliveries**. XGBoost flagged **76**. Only **nine** late orders made both queues.

<a href="https://casperluket.github.io/DelayDesk/">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/planner-mobile.png">
    <img src="https://casperluket.github.io/DelayDesk/planner.png?v=2" alt="Open the planner for 1 August 2018 with 20 slots, priority routes across Brazil and a choice of two dispatch rules">
  </picture>
</a>

**Try the day the lead changed.** Open [7 August in São Paulo](https://casperluket.github.io/DelayDesk/#planner?to=SP&day=2018-08-07&policy=deadline), select **Reveal outcomes**, then **Review 48 missed**. Switch to **Delay risk** and see how many slots the model gave the state.

## What changed in August?

Each rule used 1,069 slots over 55 active days. The last two columns count selected orders that arrived after their promised date. Random selection would flag about 47 on average.

| Approvals in 2018 | Orders | Late | XGBoost | Earliest deadline |
| --- | ---: | ---: | ---: | ---: |
| 1–31 July | 5,923 | 193 | **49** | 27 |
| 1–26 August | 6,248 | 406 | 27 | **86** |
| Total | 12,171 | 599 | 76 | **113** |

In both months, earliest deadline caught more delays in São Paulo state and XGBoost caught more in the rest of Brazil. **The margins changed.** The deadline rule’s lead in São Paulo grew from 13 to 66 while the model’s lead elsewhere shrank from 35 to 7.

<a href="https://casperluket.github.io/DelayDesk/#performance/overlap">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/overlap-mobile.png">
    <img src="https://casperluket.github.io/DelayDesk/overlap.png" alt="Explore 599 late deliveries. Both rules flagged 9, risk alone flagged 67, deadline alone flagged 104 and both missed 419.">
  </picture>
</a>

[Switch months and export the ranks](https://casperluket.github.io/DelayDesk/#performance/overlap) · [Monthly totals in SQL](warehouse/policy_report.sql) · [Overlap by destination](warehouse/policy_overlap.sql)

**Pilot the deadline rule and keep scoring the alternatives.** A three-input logistic regression beat earliest deadline in [all six earlier months](pipeline/benchmark.md#would-the-same-choice-have-worked-earlier). The [interactive audit](https://casperluket.github.io/DelayDesk/#audit) checks training cutoffs, ties and unresolved orders.

## Where would you investigate first?

Start with [shipments within São Paulo](https://casperluket.github.io/DelayDesk/#segments). Of 383 late deliveries to the state, 339 originated there. The late rate for all deliveries to São Paulo climbed from 3.4% to 9.6%. Elsewhere it rose from 3.1% to 3.5%. The records alone cannot identify the cause.

[Replay the morning of 7 August](https://casperluket.github.io/DelayDesk/#monitor/2018-08-07/SP) and press **Play**. The first alert appears on 10 August. São Paulo missed 89 deadlines in the prior week against 56.5 expected. [The national forecast hid the gap](warehouse/monitor.md).

## Would faster shipping pay for itself?

Suppose an upgrade costs R$ 4, a delay costs R$ 80 and faster shipping prevents half of delays. The [budget simulator](https://casperluket.github.io/DelayDesk/#budget) picks 919 upgrades by expected value. The model forecasts a **R$ 2,858 surplus**. Using recorded delays for those orders gives a **R$ 836 shortfall**.

These are [scenario estimates](warehouse/budget.md). Measuring actual savings requires a [controlled pilot](https://casperluket.github.io/DelayDesk/#playbook/DD-07).

## How it works

- [SQL](pipeline/orders.sql) combines item lines. [Python, pandas and NumPy](pipeline/data.py) build route and seller histories using deliveries recorded before approval.
- [XGBoost and scikit-learn](pipeline/model.py) estimate risk. [SHAP](pipeline/explanations.md) explains why one order ranked third by deadline and 112th by risk.
- [PostgreSQL and dbt](warehouse/) reconstruct both queues. [React and TypeScript](web/src) run the replay in the browser. [FastAPI](api/main.py) serves the same history locally.
- The [RAG assistant](playbook/answers.md) retrieves playbook notes with [BM25 and MiniLM](playbook/search.md). Compare [a cited answer](https://casperluket.github.io/DelayDesk/#assistant/august) with [a question the evidence cannot answer](https://casperluket.github.io/DelayDesk/#assistant/savings). The demo includes nine saved Qwen3 answers. Ask your own questions locally with pgvector and Ollama.

The replay ranks a full day at once. Of 12,661 approvals, [490 were excluded](docs/README.md#which-orders-counted). Selecting completed deliveries in hindsight can bias the results.

## Run locally

From the repository root, start the planner and API with Docker Compose. The replay is included.

```sh
docker compose up --build --wait
```

Open the [planner](http://127.0.0.1:8000/) or [API docs](http://127.0.0.1:8000/docs). Stop with `docker compose down`.

[Run the warehouse, semantic search or local LLM](docs/running.md#optional-services) · [Try the API](docs/running.md#explore-the-api) · [Develop without Docker](docs/running.md#run-the-web-app-or-api-separately)

## Rebuild the dataset

With [Python 3.12 and the pipeline dependencies](docs/running.md#rebuild-the-dataset), run the [reproduction script](pipeline/reproduce.py) to check the published results without changing them.

```sh
python pipeline/reproduce.py data/raw/olist.zip --download
```

It verifies [seven input files](pipeline/source.lock.json), refits the models and prints the monthly comparison. It then checks the scores, explanations and model audit against the four files in the demo.

## Data credits

The replay adapts the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The derived data keeps the same licence. Changes include filtering, aggregation, replacement of order and seller IDs, feature engineering and model scores. The original CSVs are excluded.

[State boundaries](web/src/brazil.json) adapted from [Natural Earth](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/) with [this script](pipeline/map.py) · [Search model credits](web/public/search-licenses.txt)
