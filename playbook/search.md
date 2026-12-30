# Finding the right dispatch note

A dispatcher asking “Did the model stay ahead in the second month?” needs [the August comparison](https://casperluket.github.io/DelayDesk/#playbook/DD-02). A search for the phrase “second month” alone gives no indication that the relevant note is about August.

Try that question in the [playbook](https://casperluket.github.io/DelayDesk/#playbook), then switch on **Search by meaning**. The first use loads MiniLM, its tokenizer and the WebAssembly runtime, about 36 MB in total. The public demo runs queries on the device. Once loaded, the open tab can search offline. If the download fails, keyword search stays available.

[![The August note links the monthly comparison to the policy report and supporting figures](https://casperluket.github.io/DelayDesk/playbook.png?v=4)](https://casperluket.github.io/DelayDesk/#playbook/DD-02)

## Run the search service

From the repository root, run the [launcher](../delaydesk.py) with Python 3.10+ and Docker Compose. It creates a local `.env` if needed. If you already have a `.env` file, set `DELAYDESK_DB_PASSWORD` there. Search and the [warehouse](../warehouse/) share the same local PostgreSQL volume and password.

```sh
python delaydesk.py search
```

Open the [local playbook](http://127.0.0.1:8001/#playbook) and enable **Search by meaning**. In this version the browser sends questions to your local API. The service runs the encoder on the CPU and compares vectors in PostgreSQL. There is no separate model server or API key.

```sh
curl -X POST http://127.0.0.1:8001/api/v1/retrieve \
  -H 'Content-Type: application/json' \
  -d '{"question":"Did the model stay ahead in the second month?","limit":3}'
```

Look for `backend` set to `pgvector` and `DD-02` at the top. Each match includes the note, source path, cosine similarity and keyword rank when available. The default planner on port 8000 also accepts this request and returns keyword matches only.

[Check the search index](http://127.0.0.1:8001/readyz) if a query fails. Run `docker compose --profile search stop search` to stop just the search service.

## How ranking works

1. A note ID opens that note directly. Otherwise [BM25](../api/lexical.py) finds up to five keyword matches, giving extra weight to words in titles.
2. [MiniLM](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) represents the question and each note as 384 numbers. A note includes its title, finding, detail and suggested action. The index stores one unit vector per note.
3. [PostgreSQL](../api/vector_store.py) or the [browser](../web/src/localEncoder.ts) compares all 13 notes by cosine similarity. Keyword matches qualify automatically. Other notes need a cosine of at least 0.35. A keyword match gets a bonus of 0.15 divided by its rank, starting at one.

A high similarity means the topics are close. It cannot establish that the note answers every part of a question. Check the linked analysis before acting on the result.

## How well did it work?

Each of the 13 notes has two [example questions](questions.json) with a single target citation. Six more questions concern unrelated topics. We used the same examples to choose the thresholds, so these counts describe the development set only.

| Retrieval | Target first | Target in first three | Unrelated questions with no match |
| --- | ---: | ---: | ---: |
| Keywords | 17 / 26 | 21 / 26 | 6 / 6 |
| Keywords and MiniLM | 20 / 26 | 23 / 26 | 6 / 6 |

With the search service running, compare the two rankings and inspect the misses.

```sh
python -m pipeline.evaluate_retrieval --misses
```

## Edit and rebuild the notes

Edit the [handbook](README.md) and run these commands from the repository root in a Python 3.12 environment. The model files stay out of Git. The web development server can use them directly.

```sh
python -m pip install -r api/search-requirements.txt
python -m pipeline.build_playbook
python -m pipeline.fetch_encoder web/public/encoder
python -m pipeline.embed_playbook web/public/encoder
```

If the note text changed, rebuild the assistant image and [refresh the saved answers](answers.md#refresh-the-examples) so the citations reflect the new edition.

The [download script](../pipeline/fetch_encoder.py) checks the pinned [ONNX conversion](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) against file hashes. The API checks that the saved vectors correspond to the current text and model revision before loading them. [Search component credits and licences](../web/public/search-licenses.txt).
