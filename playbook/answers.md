# Answers a dispatcher can check

**[How did travel time compare with earliest deadline in July and August?](https://casperluket.github.io/DelayDesk/#assistant/august)**

> In July, travel time flagged 57 late deliveries and earliest deadline flagged 27. In August, travel time flagged 98 and earliest deadline flagged 86.

[Read the cited passage in DD-02](https://casperluket.github.io/DelayDesk/#playbook/DD-02) or [reproduce the comparison in SQL](../warehouse/policy_report.sql). Both policies had up to 20 slots per day.

**[How much did Olist save by using express delivery?](https://casperluket.github.io/DelayDesk/#assistant/savings)**

The assistant returned `no_evidence`. We have a [cost scenario](https://casperluket.github.io/DelayDesk/#playbook/DD-06) and a [proposed pilot](https://casperluket.github.io/DelayDesk/#playbook/DD-07). Neither measures actual savings.

These are two of [nine saved examples](../web/public/briefings.json) generated locally with [Qwen3 4B Instruct](https://ollama.com/library/qwen3:4b-instruct). The file records the model digest, Ollama version, handbook revision and passage references for each answer. The examples illustrate the workflow. They do not measure performance on new questions.

## Run the assistant

Use Docker Compose and Python 3.10+ from the repository root. [The launcher](../delaydesk.py) creates a local `.env` if needed. If you already have this file, set `DELAYDESK_DB_PASSWORD` there. Keep the same password as the [warehouse](../warehouse/) and [search service](search.md).

```sh
python delaydesk.py assistant
```

Open the [local assistant](http://127.0.0.1:8002/#assistant) and type a question into **Ask your local model**. Each request stands on its own. The model uses the playbook, so changing a slider in the planner does not change its evidence. Use the planner or budget simulator for custom scenarios.

The first run downloads the Docker images and about 2.5 GB of model weights. A named volume keeps the model between runs. PostgreSQL and Ollama stay inside the Compose network. The planner and [API](http://127.0.0.1:8002/docs) listen on your machine. No cloud API key is needed.

```sh
curl -X POST http://127.0.0.1:8002/api/v1/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"Did the model stay ahead in the second month?"}'
```

The first response can take longer while the model loads. [Check readiness](http://127.0.0.1:8002/readyz) to see whether the search index and model are available. If the model is missing, rerun the launcher to download it. To stop the assistant, run `docker compose --profile assistant stop assistant ollama`. This leaves the shared database running for the other profiles.

## Read the response

| Status | What the client can show |
| --- | --- |
| `answered` | Each point has a `note_id` and a `section`. Look up that field on the corresponding entry in `sources` for the exact supporting passage. |
| `no_evidence` | No note matched, or the model could not establish the answer. Any related notes are reading suggestions. |
| `sources_only` | Generation was disabled, busy, unavailable or failed validation. Show the sources directly. The `reason` field explains what happened. |

The [retriever](../api/retrieval.py) ranks up to three notes using keywords and cosine similarity. The [assistant](../api/assistant.py) asks Qwen to select one note that can answer the entire question. It can decline at this stage. A second call sees only the selected evidence and the question. Both calls use [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs).

The API resolves references from the handbook and rejects drafts with unknown citations, links or numeric figures missing from the cited section. Those checks cannot catch every mistake. A model can still swap the labels on two valid numbers. Read the passage before making a dispatch or spending decision.

## Refresh the examples

With the model available, generate a candidate file and review the wording and cited passages before replacing the published examples.

```sh
docker compose --profile assistant exec -T assistant python -m pipeline.build_briefings > briefings.candidate.json
```

The [builder](../pipeline/build_briefings.py) calls the same FastAPI handler as the live service. The saved examples used MiniLM in memory. Docker runs the same retrieval rules against pgvector. Model output may vary by runtime and hardware.
