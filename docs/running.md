# Run DelayDesk

[Live demo](https://casperluket.github.io/DelayDesk/) · [Architecture](README.md) · [Results](../README.md#what-changed-in-august)

## Planner and API

The checkout includes the scored orders, model explanations and dashboard reports. The default service needs Docker Compose. It runs without a database, a model download or an API key.

```sh
git clone https://github.com/CasperLukeT/DelayDesk.git
cd DelayDesk
docker compose up --build --wait
```

Start with [morning checks](http://127.0.0.1:8000/) or go straight to the [planner](http://127.0.0.1:8000/#planner). The planner footer links to the [interactive API docs](http://127.0.0.1:8000/docs) and the nationwide queue for the current date, capacity and rule. [Check the service](http://127.0.0.1:8000/healthz) for the loaded order count of 12,171. Run `docker compose down` when you finish.

## Optional services

From the repository root, pick the command for the service you need. Each works independently with Docker Compose and Python 3.10+. The launcher uses only the Python standard library.

| What you want to do | Command | Where to look |
| --- | --- | --- |
| Rebuild the PostgreSQL tables and check both dashboard reports with dbt | `python delaydesk.py warehouse` | [Explore the results in SQL](../warehouse/) |
| Find handbook notes by meaning with MiniLM and pgvector | `python delaydesk.py search` | [Local playbook](http://127.0.0.1:8001/#playbook) · [How ranking works](../playbook/search.md) |
| Ask your own questions with Qwen through Ollama | `python delaydesk.py assistant` | [Local assistant](http://127.0.0.1:8002/#assistant) · [How to check an answer](../playbook/answers.md) |

The assistant downloads about 2.5 GB of model weights on first use. All three commands share a local database. [The launcher](../delaydesk.py) saves a random password in a new `.env` file that Git ignores. If you already have a `.env` file, set `DELAYDESK_DB_PASSWORD` there. Keep the password for the lifetime of the database.

Run `docker compose --profile "*" down` to stop all services and keep the database and model for next time.

## Explore the API

[Morning results](http://127.0.0.1:8000/api/v1/mornings) include all five daily limits. [Daily lists at 20 checks](http://127.0.0.1:8000/api/v1/mornings/20) include each selected order and its outcome. Replace `20` with `5`, `10`, `30` or `50` to change the limit. The dispatch endpoints below cover the separate decision at approval.

Start with [five orders](http://127.0.0.1:8000/api/v1/queue/2018-08-01?capacity=5&policy=risk), then [compare the two rules over July](http://127.0.0.1:8000/api/v1/compare?start=2018-07-01&end=2018-07-31&capacity=20). The comparison should return 569 slots, 49 late deliveries flagged by risk and 27 by deadline. In a shell with curl, run

```sh
curl "http://127.0.0.1:8000/api/v1/queue/2018-08-01?capacity=5&policy=risk"
curl "http://127.0.0.1:8000/api/v1/compare?start=2018-07-01&end=2018-07-31&capacity=20"
```

The queue omits outcomes by default. Append `&reveal=true` to see how many deliveries arrived late. Use `GET /api/v1/days` for available dates. The full historical snapshot at `GET /api/v1/replay` includes recorded outcomes.

For a single order, [`GET /api/v1/explanations/98A99076`](http://127.0.0.1:8000/api/v1/explanations/98A99076) returns the model baseline, all 12 inputs and their contributions to the score.

Search the handbook with [`GET /api/v1/playbook?q=Sao%20Paulo`](http://127.0.0.1:8000/api/v1/playbook?q=Sao%20Paulo) or look up a citation such as [DD-03](http://127.0.0.1:8000/api/v1/playbook/DD-03). Use `POST /api/v1/retrieve` on port 8001 for semantic search or `POST /api/v1/ask` on port 8002 for a cited answer.

On each port, `GET /healthz` reports the loaded order count and configuration. `GET /readyz` checks the active search index and model inventory. A missing dependency returns HTTP 503 with its status. You can still use the dispatch queue.

## Run the web app or API separately

For frontend work, use Node.js 22.14 or newer. From the repository root, run

```sh
cd web
npm ci
npm run dev
```

Open the address Vite prints. The dev server reads the snapshot in `web/public`. To enable on-device semantic search, run `python -m pipeline.fetch_encoder web/public/encoder` from the repository root with Python 3.12. [Search setup](../playbook/search.md#edit-and-rebuild-the-notes) covers rebuilding the embeddings if you edit the notes.

For the API, use a Python 3.12 virtual environment from the repository root.

```sh
python -m pip install -r api/requirements.txt
python -m uvicorn api.main:app --port 8000
```

Open [FastAPI’s interactive docs](http://127.0.0.1:8000/docs) to call the endpoints. Use the [Compose service](#planner-and-api) to run React and FastAPI together on one port.

## Rebuild the dataset

Start in the repository root with a Python 3.12 virtual environment. These commands rebuild the results from [Olist’s original files](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) and leave the dashboard files untouched.

```sh
python -m pip install -r pipeline/requirements.txt
python pipeline/reproduce.py data/raw/olist.zip --download
```

The first run downloads about 45 MB from Kaggle. If you already have the ZIP, pass its path and omit `--download`. The [source checks](../pipeline/source.py) verify the size and checksum of each of the [seven CSVs](../pipeline/source.lock.json) inside the archive. They never replace an existing ZIP.

[The build](../pipeline/reproduce.py) reconciles 99,441 orders, 112,650 item rows, merchandise and freight before filtering. The planner and its [explanations](../pipeline/explanations.md) share one fitted model. The [audit](../pipeline/benchmark.md) starts from all approvals so it can also rank unresolved orders.

At 20 checks per morning, expect **378** late orders for DelayDesk, **360** for deadlines with a pickup tie-break and **296** for deadlines alone. The separate approval study gives **113** by deadline and **76** for the original model. The command compares all ten files, including `mornings.json` and the five daily lists under `mornings/`, byte for byte with `web/public`. It exits with a list of any missing or changed files.

To keep a separate copy for review, run

```sh
python pipeline/reproduce.py data/raw/olist.zip --out artifacts/replay
```

Use `--out web/public` only when you want to update the dashboard. Then run `python delaydesk.py warehouse` to check the [SQL reports](../warehouse/) against the snapshot. Add `--write` to the warehouse command to replace the segment and forecast files. Rebuild any running planner image to serve updated data.

To inspect exclusions alone, run `python pipeline/build.py data/raw/olist.zip --audit-only`. This skips model training.
