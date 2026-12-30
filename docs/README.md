# How DelayDesk works

[Morning checks](https://casperluket.github.io/DelayDesk/) · [Dispatch planner](https://casperluket.github.io/DelayDesk/#planner) · [Run locally](running.md) · [Read the findings](../README.md#what-changed-in-august)

The [morning list](../pipeline/mornings.md) helps support staff find parcels that need a follow-up. It uses courier scans available before 9 am. The dispatch planner below answers a different question at order approval, before those scans exist.

The unit of work is an order. One order can contain several items, but a dispatch team only needs one slot to fast-track it. The same order code follows the shipment through the planner, the API, the warehouse and the CSV exports.

```mermaid
flowchart TD
    source["Olist · 7 CSV files"] --> orders["SQLite · one row per order"]
    orders --> history["pandas and NumPy · history at approval"]
    history --> checks["Open orders and courier scans at 9 am"]
    checks --> support["XGBoost · delay and remaining travel time"]
    support --> planner
    support --> api
    history --> transit["Travel time · typical and slower trips"]
    transit --> snapshot
    history --> model["XGBoost · calibrated delay risk"]
    model --> snapshot["Scored order snapshot"]
    snapshot --> warehouse["PostgreSQL and dbt"]
    snapshot --> api["FastAPI"]
    snapshot -->|GitHub Pages| planner["React planner"]
    warehouse -->|Segments and morning checks| planner
    api -->|Local service| planner
```

[The public build](../.github/workflows/pages.yml) serves static files. [The Docker build](../Dockerfile) serves the app and API together. Both use the same [scored orders](../web/public/replay.json), so moving a slider never requires training a model or contacting a remote service.

## Follow one order

[Order 98A99076](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20) was approved on 1 August and due the next day. It ranked **fourth** by travel time, **third** by deadline and **112th** by predicted risk. Select **Reveal outcome** to see when it arrived.

| Step | What happened | Where to look |
| --- | --- | --- |
| Build the order | SQL sums merchandise, weight and freight before assigning a delivery outcome. | [Order query](../pipeline/orders.sql) |
| Measure the route | The trip stayed within São Paulo. Typical transit took about four days, based on earlier deliveries. | [Historical features](../pipeline/data.py) |
| Estimate risk | The tight deadline raised the estimate. The short route pushed it back down. The final score was 7.3%. | [All 12 inputs and SHAP values](../pipeline/explanations.md) |
| Allocate capacity | Each rule ranks all 326 orders that day. The lower display code breaks a tie. | [TypeScript ranking](../web/src/domain.ts) · [API](../api/dispatch.py) · [dbt](../warehouse/models/marts/fct_dispatch.sql) |
| Review the decision | It arrived five days late. At 20 slots, both travel time and deadline picked it. | [Compare individual ranks](https://casperluket.github.io/DelayDesk/#performance/overlap) · [Reproduce the counts](../warehouse/policy_overlap.sql) |

[Select São Paulo on the map](https://casperluket.github.io/DelayDesk/#planner?to=SP). The filter preserves nationwide positions. At 20 slots, the travel time ranking selects 12 orders for São Paulo. The team still has 20 slots for Brazil as a whole.

Use **Copy link** beside **Your picks** to share a day, capacity, rule and optional destination. Your teammate can make a choice before revealing the outcomes. For example, [open 7 August nationwide](https://casperluket.github.io/DelayDesk/#planner?day=2018-08-07) and compare the three methods at 20 slots.

<details>
<summary>See the full planner</summary>

<a href="https://casperluket.github.io/DelayDesk/#planner">
  <picture>
    <source media="(max-width: 600px)" srcset="https://casperluket.github.io/DelayDesk/planner-mobile.png?v=7">
    <img src="https://casperluket.github.io/DelayDesk/planner.png?v=7" alt="Planner for 1 August with the map, daily limit and delivery rules">
  </picture>
</a>

</details>

<details>
<summary>See the destination filter and all three queues</summary>

[![On 1 August 12 travel time slots, two risk slots and 17 deadline slots went to São Paulo](https://casperluket.github.io/DelayDesk/routes.png?v=7)](https://casperluket.github.io/DelayDesk/#planner?to=SP)

</details>

## Which orders counted?

[Eligibility rules](../pipeline/orders.sql) left 12,171 of 12,661 approvals between 1 July and 26 August 2018. Each needed a completed delivery, one seller and consistent timestamps. A delivery is late if it arrives after the promised calendar date. Each excluded order counts once.

[![The 490 exclusions include 242 orders without a completed delivery and 210 with multiple sellers](https://casperluket.github.io/DelayDesk/coverage.png?v=7)](https://casperluket.github.io/DelayDesk/#performance)

**At approval.** Route and seller histories use deliveries recorded strictly before approval. The [model](../pipeline/model.py) learned from 63,352 earlier orders. Another 6,327 May orders calibrated the probabilities. The original study selected completed deliveries in hindsight. Some outcomes would still have been unknown at training time.

**At dispatch.** The replay ranks a whole day together. A live queue would need a pickup time and rules for cancellations. The [audit](../pipeline/benchmark.md) refits the models with outcomes observed by each cutoff, tries a wider queue with unresolved orders and examines the effect of tied deadlines.

**The next morning.** The [monitor](../warehouse/monitor.md) groups by promised date and hides deliveries that have yet to be recorded. That distinction explains why a bad batch on 7 August becomes visible to the team several days later.

## How does the assistant use evidence?

Try [“How did travel time compare with earliest deadline in July and August?”](https://casperluket.github.io/DelayDesk/#assistant/august) The [retriever](../api/retrieval.py) combines BM25 keyword matches with MiniLM similarity to find [DD-02](https://casperluket.github.io/DelayDesk/#playbook/DD-02). The [assistant](../api/assistant.py) uses a local Qwen3 model through Ollama to select evidence and draft a cited answer. The API checks citations and figures against the passage. The [chart](../web/src/AnswerChart.tsx) calculates the monthly totals directly from orders.

[![An August answer alongside the underlying comparison and a citation to DD-02](https://casperluket.github.io/DelayDesk/assistant.png?v=7)](https://casperluket.github.io/DelayDesk/#assistant/august)

- **Public demo** — [Search by meaning](../playbook/search.md) loads about 36 MB on first use and runs in the browser. The nine [saved answers](../web/public/briefings.json) include one question the evidence cannot resolve.
- **Local service** — [Run the assistant](running.md#optional-services) to search with pgvector and ask new questions. The model sees the retrieved playbook text. Changes to dashboard sliders stay in the dashboard.

Citations help readers check a claim. A model can still swap two valid numbers. [Read the passage or inspect the original comparison](../playbook/answers.md#read-the-response) before acting.
