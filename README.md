# DelayDesk

**326 orders came in. You can fast-track 20. Which ones do you pick?**

[**Open the live planner ↗**](https://casperluket.github.io/DelayDesk/) · [Results](#what-changed-in-august) · [Run locally](#run-locally)

Choose a dispatch rule, move the capacity slider and reveal which deliveries arrived late. Then see how your choice holds up over 55 active days in a Brazilian marketplace.

[![DelayDesk showing the 1 August dispatch queue, Brazilian shipping routes and capacity controls](https://casperluket.github.io/DelayDesk/planner.png)](https://casperluket.github.io/DelayDesk/)

## What changed in August?

In July, the model flagged almost twice as many late deliveries as the earliest-deadline rule. In August, the order reversed. A team looking at July alone would have put the weaker policy into service just as late deliveries became more frequent.

| Approval dates in 2018 | Orders | Arrived late | Flagged by XGBoost | Flagged by earliest deadline |
| --- | ---: | ---: | ---: | ---: |
| 1–31 July | 5,923 | 193 | **49** | 27 |
| 1–26 August | 6,248 | 406 | 27 | **86** |
| Total | 12,171 | 599 | 76 | **113** |

Both queues had up to 20 slots per day. They used 1,069 each. Random selection at the same daily limit would flag about 47 late orders on average.

**Dispatch recommendation.** Keep earliest deadline as the default operating rule while monitoring the model alongside it. Before paying to expedite orders, run an experiment to measure how often faster shipping actually prevents a late delivery. Historical records only tell us what arrived late.

## How it works

1. [SQL](pipeline/orders.sql) rolls item lines up to one row per order. The analysis covers delivered orders with a single seller and consistent timestamps. A delivery is late if it arrives after the promised calendar date.
2. [Python, pandas and NumPy](pipeline/data.py) estimate shipping distance and typical transit time. For each approval, the route and seller histories only include orders already delivered.
3. [XGBoost and scikit-learn](pipeline/build.py) learn from 63,352 earlier orders and calibrate probabilities on 6,327 May orders. The replay starts in July. No outcome from the order being scored enters its features.
4. [React and TypeScript](web/src) rank each day's orders and compare both strategies at equal capacity. Recharts plots the cumulative results. The browser reads a compact, anonymised snapshot, so the demo needs no login or server.

The replay groups approvals by day and excludes cancelled, undelivered and multi-seller orders. This makes comparisons reproducible but limits what they can tell us about a live queue. Map arcs connect states and do not trace actual carrier journeys.

## Run locally

With Node.js 22.14 or newer, start from the repository root.

```sh
cd web
npm ci
npm run dev
```

The example data is included. To rebuild it from the original CSV archive, download [Olist's public dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) and run these commands from the repository root in a Python 3.12 environment.

```sh
python -m pip install -r pipeline/requirements.txt
python pipeline/build.py /path/to/olist.zip
```

## Data credits

The replay adapts the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce). The derived data is shared under the same [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) terms. Changes include filtering, aggregation, replacement of order IDs, feature engineering and model scores. The original CSV files are excluded.

[State boundaries](web/src/brazil.json) were converted from [Natural Earth, Admin 1 at 1:50m](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/) using [this script](pipeline/map.py).
