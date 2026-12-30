# DelayDesk

**326 orders came in. You can fast-track 20. Which ones do you pick?**

[**Open the live planner ↗**](https://casperluket.github.io/DelayDesk/) · [Dispatch assistant](https://casperluket.github.io/DelayDesk/#assistant/august) · [Delay patterns](https://casperluket.github.io/DelayDesk/#segments) · [Budget simulator](https://casperluket.github.io/DelayDesk/#budget) · [Run locally](#run-locally)

Choose a dispatch rule, move the capacity slider and reveal which deliveries arrived late. Then see how your choice holds up over 55 active days in a Brazilian marketplace.

[![DelayDesk showing the 1 August dispatch queue, Brazilian shipping routes and capacity controls](https://casperluket.github.io/DelayDesk/planner.png)](https://casperluket.github.io/DelayDesk/)

Try two orders from the same shift. The model ranked [a shipment to Maranhão](https://casperluket.github.io/DelayDesk/#order/12D7E2A5) first and [a São Paulo order due the next day](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20) 112th. Open each one and select **Reveal outcome**.

<details>
<summary>Why did the model pass over the São Paulo order?</summary>

The short delivery window pushed the score up. The route’s typical transit time, freight and distance pulled it back down. Switch between odds and SHAP values, then select an input to see what the model knew at approval.

[![A São Paulo order ranked third by deadline and 112th by predicted risk, with its six largest SHAP contributions](https://casperluket.github.io/DelayDesk/order.png)](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20)

[How the scores are explained](pipeline/explanations.md) · [Would a buffer for slower trips help?](pipeline/explanations.md#what-if-the-trip-takes-longer-than-usual)

</details>

## What changed in August?

In July, the model flagged almost twice as many late deliveries as the earliest-deadline rule. In August, the order reversed. A team looking at July alone would have put the weaker policy into service just as late deliveries became more frequent.

| Approval dates in 2018 | Orders | Arrived late | Flagged by XGBoost | Flagged by earliest deadline |
| --- | ---: | ---: | ---: | ---: |
| 1–31 July | 5,923 | 193 | **49** | 27 |
| 1–26 August | 6,248 | 406 | 27 | **86** |
| Total | 12,171 | 599 | 76 | **113** |

Both queues had up to 20 slots per day. They used 1,069 each. Random selection at the same daily limit would flag about 47 late orders on average. [Reproduce the table in SQL](warehouse/policy_report.sql).

**Use earliest deadline as the starting point for a [pilot](https://casperluket.github.io/DelayDesk/#playbook/DD-07).** Score the same orders with the models in parallel. In six earlier monthly comparisons, a simple logistic regression beat the deadline rule every month. A pilot would also measure how often faster shipping actually prevents a delay.

<details>
<summary>Would different training dates or tie-breaks change the result?</summary>

The original study selected completed deliveries in hindsight. Refitting with delivery records available at each cutoff changed the XGBoost count from 76 to 79. Logistic regression caught 81 using just three inputs. Even the least favourable way to break ties between identical deadlines would have caught 87.

[Explore the model audit](https://casperluket.github.io/DelayDesk/#audit) or [read the comparison](pipeline/benchmark.md). Try August with 20 slots and look at the highest risk band.

[![Comparison at equal capacity, with precision, recall and a breakdown of forecast errors](https://casperluket.github.io/DelayDesk/audit.png)](https://casperluket.github.io/DelayDesk/#audit)

</details>

## Where would you investigate first?

Start with deliveries to **São Paulo state**. Its late rate rose from 3.4% in July to 9.6% over 1–26 August. Across the rest of Brazil, the rate moved from 3.1% to 3.5%. Of the 383 late orders going to São Paulo across both periods, 339 also shipped from there.

On [7 August](https://casperluket.github.io/DelayDesk/#planner?to=SP&day=2018-08-07&policy=deadline), 60 of the 71 late deliveries were bound for São Paulo. The risk model gave the state **zero slots**. The deadline rule gave it **17** and flagged 12 of those delays. Select **Largest gap** in [Performance](https://casperluket.github.io/DelayDesk/#performance) to see how that day compares with the rest of the replay.

**Could the team have seen it coming?** [Replay the morning of 7 August](https://casperluket.github.io/DelayDesk/#monitor/2018-08-07/SP) and press **Play**. The first alert comes on 10 August. São Paulo missed 89 deadlines against 56.5 expected. Brazil as a whole missed fewer than forecast. [See which orders were still open](warehouse/monitor.md).

<details>
<summary>Follow an order from the map to the queue</summary>

On [1 August](https://casperluket.github.io/DelayDesk/#planner?to=SP), only two São Paulo orders made the risk queue. They kept their nationwide ranks of 14 and 16. Choose another destination on the map or search for a route like `SP → PA` with the filter cleared.

[![The São Paulo filter shows which orders each rule prioritised on 1 August and how many arrived late](https://casperluket.github.io/DelayDesk/routes.png)](https://casperluket.github.io/DelayDesk/#planner?to=SP)

Open [Segments](https://casperluket.github.io/DelayDesk/#segments) to compare destinations, categories and sellers. Sort by volume or late rate, raise the minimum order count and download the affected orders for a closer look.

[![July and August late rates for São Paulo alongside destination volumes and forecast delays](https://casperluket.github.io/DelayDesk/segments.png)](https://casperluket.github.io/DelayDesk/#segments)

</details>

## Would faster shipping pay for itself?

Suppose each upgrade costs R$ 4, each delay costs R$ 80 and faster shipping prevents half of delays. An order needs more than a **10% chance of arriving late** to justify the fee. The [expected value rule](https://casperluket.github.io/DelayDesk/#budget) leaves 150 slots open and spends R$ 600 less than filling the risk queue.

Would you fund it? The model forecasts a **R$ 2,858 surplus**. Using recorded delays instead gives an **R$ 836 shortfall**. Both estimates depend on the assumed costs and prevention rate. Olist provides no evidence of what an upgrade would have changed.

<details>
<summary>Explore the assumptions and break-even points</summary>

[![Budget simulator comparing three dispatch rules as the share of delays prevented changes](https://casperluket.github.io/DelayDesk/budget.png)](https://casperluket.github.io/DelayDesk/#budget)

Try [adding 20% of order value to the loss](https://casperluket.github.io/DelayDesk/#budget?share=20). Order **#FB719725** moves from 17th by risk to first by expected value on 1 August. Open it to see the calculation. Select **Show cutoff** to compare the last order that gets a slot and the first one left out.

[Follow the decision from one order to the full budget](warehouse/budget.md) · [Reproduce the comparison in SQL](warehouse/budget_report.sql)

</details>

## From a question to the evidence

**[Did the model stay ahead in the second month?](https://casperluket.github.io/DelayDesk/#assistant/august)** Open the dispatch assistant to see the answer, compare both months and read the exact passage the model used. Then try [How much did Olist save?](https://casperluket.github.io/DelayDesk/#assistant/savings) The assistant declines because the replay contains no record of an intervention.

The public demo has nine saved examples generated with Qwen3 4B. The charts use the underlying order records. [Run the local assistant](playbook/answers.md) to ask your own questions through the same interface.

[![A saved answer with monthly policy results and the exact passage from the dispatch playbook](https://casperluket.github.io/DelayDesk/assistant.png)](https://casperluket.github.io/DelayDesk/#assistant/august)

<details>
<summary>Search the playbook by meaning</summary>

Try the same “second month” question in the [playbook](https://casperluket.github.io/DelayDesk/#playbook). Keywords alone miss it. Turn on **Search by meaning** to find [the July and August comparison](https://casperluket.github.io/DelayDesk/#playbook/DD-02). The first use loads about 36 MB. MiniLM runs in your browser and your question stays on your device.

[![A playbook note about the August change with links to the monthly results and dashboard](https://casperluket.github.io/DelayDesk/playbook.png)](https://casperluket.github.io/DelayDesk/#playbook/DD-02)

</details>

## How it works

1. [SQL](pipeline/orders.sql) rolls item lines up to one row per order. The analysis covers delivered orders with a single seller and consistent timestamps. A delivery is late if it arrives after the promised calendar date.
2. [Python, pandas and NumPy](pipeline/data.py) estimate shipping distance and typical transit time. For each approval, the route and seller histories only include orders already delivered.
3. [XGBoost and scikit-learn](pipeline/build.py) learn from 63,352 earlier orders and calibrate probabilities on 6,327 May orders. The replay starts in July. The [model audit](pipeline/benchmark.md) repeats the analysis with stricter delivery cutoffs and a three-variable baseline.
4. [React and TypeScript](web/src) rank each day's orders and compare both strategies at equal capacity. Recharts plots the cumulative results. The public demo reads a compact, anonymised snapshot on GitHub Pages.
5. [FastAPI](api/main.py) makes the same decisions available to other applications. The Docker build serves the dashboard and API together. It loads the scores once and checks them against the published order counts.
6. [PostgreSQL and dbt](warehouse/) rebuild both queues from approval data, then join the outcomes. The [forecast monitor](warehouse/monitor.md) reconstructs 50 morning checks using only delivery records available before each day began.
7. [Playbook search](playbook/search.md) combines BM25 keyword matches with MiniLM embeddings. The browser scores the notes locally. The optional FastAPI service uses pgvector in PostgreSQL.
8. [Retrieval-augmented generation (RAG)](api/assistant.py) uses a local Qwen model through Ollama. Each answer points to a specific passage. The API checks the citations and figures before returning the text.

## Which orders counted?

Of 12,661 approvals in the replay period, 12,171 had a completed delivery, a single seller and usable timestamps. The remaining 490 matter. In a live queue, you would not know at approval which orders would eventually be cancelled. The results here describe completed deliveries.

Open [Performance](https://casperluket.github.io/DelayDesk/#performance) and switch **Order coverage** between the replay dates and the full dataset. Each excluded order counts once, even when it fails several checks.

<details>
<summary>See the breakdown for the replay dates</summary>

![Order counts and reasons for exclusion](https://casperluket.github.io/DelayDesk/coverage.png)

</details>

## Run locally

From the repository root, start the planner and API with Docker Compose. The replay is included. You can try the full dispatch exercise without a database or API key.

```sh
docker compose up --build --wait
```

Open the [planner](http://127.0.0.1:8000/) or [interactive API docs](http://127.0.0.1:8000/docs). The planner footer links to the queue for the date, capacity and policy you chose. Run `docker compose down` when you finish.

### Optional services

Pick a command below. Each one works from a fresh checkout with Docker Compose and Python 3.10+ using only the standard library.

| What you want to do | Command | Where to look |
| --- | --- | --- |
| Rebuild the PostgreSQL tables and check both dashboard reports with dbt | `python delaydesk.py warehouse` | [Explore the results in SQL](warehouse/) |
| Find handbook notes by meaning with MiniLM and pgvector | `python delaydesk.py search` | [Local playbook](http://127.0.0.1:8001/#playbook) · [How ranking works](playbook/search.md) |
| Ask your own questions with Qwen through Ollama | `python delaydesk.py assistant` | [Local assistant](http://127.0.0.1:8002/#assistant) · [How to check an answer](playbook/answers.md) |

The assistant downloads about 2.5 GB of model weights on first use. All three commands share a local database. [The launcher](delaydesk.py) saves a random password in a new `.env` file that Git ignores. If you already have a `.env` file, set `DELAYDESK_DB_PASSWORD` there. Keep the password for the lifetime of the database.

Run `docker compose --profile "*" down` to stop all services and keep the database and model for next time.

<details>
<summary>Explore the API</summary>

Try a queue of five orders, then compare the two rules over July.

```sh
curl "http://127.0.0.1:8000/api/v1/queue/2018-08-01?capacity=5&policy=risk"
curl "http://127.0.0.1:8000/api/v1/compare?start=2018-07-01&end=2018-07-31&capacity=20"
```

The queue omits outcomes by default. Append `&reveal=true` to see how many deliveries arrived late. Use `GET /api/v1/days` for available dates. The full historical snapshot at `GET /api/v1/replay` includes recorded outcomes.

For a single order, [`GET /api/v1/explanations/98A99076`](http://127.0.0.1:8000/api/v1/explanations/98A99076) returns the model baseline, all 12 inputs and their contributions to the score.

Search the handbook with [`GET /api/v1/playbook?q=Sao%20Paulo`](http://127.0.0.1:8000/api/v1/playbook?q=Sao%20Paulo) or look up a citation such as [DD-03](http://127.0.0.1:8000/api/v1/playbook/DD-03). Use `POST /api/v1/retrieve` on port 8001 for semantic search or `POST /api/v1/ask` on port 8002 for a cited answer.

On each port, `GET /healthz` reports the loaded order count and configuration. `GET /readyz` checks the active search index and model inventory. A missing dependency returns HTTP 503 with its status. You can still use the dispatch queue.

</details>

<details>
<summary>Run the web app or API separately</summary>

For frontend work, use Node.js 22.14 or newer.

```sh
cd web
npm ci
npm run dev
```

For the API, use a Python 3.12 environment from the repository root.

```sh
python -m pip install -r api/requirements.txt
python -m uvicorn api.main:app --port 8000
```

</details>

## Rebuild the dataset

The demo includes all the data it needs. To reproduce the results from [Olist's original files](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce), use Python 3.12 from the repository root.

```sh
python -m pip install -r pipeline/requirements.txt
python pipeline/build.py data/raw/olist.zip --download
python pipeline/explain.py data/raw/olist.zip
python pipeline/benchmark.py data/raw/olist.zip
```

The build reuses an existing ZIP. It checks the [seven input files](pipeline/source.lock.json), then reconciles order counts, item counts, merchandise and freight against the source before applying exclusions. To see the counts alone, run the build with `--audit-only`. The next two commands rebuild the order explanations and the model audit.

## Data credits

The replay adapts the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce). The derived data is shared under the same [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) terms. Changes include filtering, aggregation, replacement of order and seller IDs, feature engineering and model scores. The original CSV files are excluded.

[State boundaries](web/src/brazil.json) were converted from [Natural Earth, Admin 1 at 1:50m](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/) using [this script](pipeline/map.py).
