# <img src="web/src/mark.svg" width="28" height="28" alt=""> DelayDesk

**326 orders are ready. Only 20 fit on the express truck. Which do you send first?**

[**Try one day**](https://casperluket.github.io/DelayDesk/) · [Full planner](https://casperluket.github.io/DelayDesk/#planner) · [Case study (PDF)](https://casperluket.github.io/DelayDesk/dispatch-brief.pdf) · [How it works](docs/) · [Run locally](#run-locally)

Choose the orders due soonest or the ones most likely to arrive late. See what actually happened that day, then try the same decision across 12,171 real orders from Olist, a Brazilian marketplace.

<a href="https://casperluket.github.io/DelayDesk/">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/start-mobile.png">
    <img src="https://casperluket.github.io/DelayDesk/start.png" alt="Try the first delivery day. Choose the 20 orders due soonest or the 20 most likely to be late.">
  </picture>
</a>

[Follow one order that arrived five days late](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20) · [Ask why the result changed](https://casperluket.github.io/DelayDesk/#assistant/august)

## What changed in August?

The deadline rule flagged **113 of the 599 late orders**. XGBoost flagged **76**. Only **nine** late orders made both queues.

Each rule used 1,069 spots over 55 days from 1 July to 26 August 2018. The last two rows count the late orders each rule spotted.

| Measure | July | August |
| --- | ---: | ---: |
| Orders | 5,923 | 6,248 |
| Late | 193 | 406 |
| XGBoost | **49** | 27 |
| Deadline | 27 | **86** |

In São Paulo, the deadline rule’s lead grew from 13 delays to 66. In the rest of Brazil, XGBoost stayed ahead but its lead shrank from 35 to seven.

**Try the day the lead changed.** Open [7 August in São Paulo](https://casperluket.github.io/DelayDesk/#planner?to=SP&day=2018-08-07&policy=deadline), select **Reveal outcomes**, then **Review 48 missed**. Switch to **Delay risk** and see how many spots went to the state.

<a href="https://casperluket.github.io/DelayDesk/#performance/overlap">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/overlap-mobile.png?v=4">
    <img src="https://casperluket.github.io/DelayDesk/overlap.png?v=4" alt="Explore 599 late deliveries. Both rules flagged 9, risk alone flagged 67, deadline alone flagged 104 and both missed 419.">
  </picture>
</a>

[Switch months and export the ranks](https://casperluket.github.io/DelayDesk/#performance/overlap) · [Monthly totals in SQL](warehouse/policy_report.sql) · [Overlap by destination](warehouse/policy_overlap.sql)

**Try the deadline rule in a controlled pilot.** A different model did better in [all six earlier months](pipeline/benchmark.md#would-the-same-choice-have-worked-earlier). [Check how the comparison changes](https://casperluket.github.io/DelayDesk/#audit) when the team has incomplete delivery records.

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

Open [the first delivery day](http://127.0.0.1:8000/), [the planner](http://127.0.0.1:8000/#planner) or [the API docs](http://127.0.0.1:8000/docs). Stop with `docker compose down`.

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
