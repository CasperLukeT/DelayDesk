# Dispatch playbook

A shift lead has to decide which orders to prioritise, when to investigate a route and whether faster shipping is worth the cost. These notes use the July and August 2018 [Olist replay](https://casperluket.github.io/DelayDesk/). The guidance is a proposal for this case study. Olist did not supply operating policies or intervention costs.

[Search the playbook](https://casperluket.github.io/DelayDesk/#playbook) or use a note number to share the evidence behind a decision.

## DD-01 · Which orders should go first?

*Dispatch guidance*

Start with the travel time ranking for express upgrades. At 20 slots per day, this rule flagged 155 of the 599 actual delays. Earliest deadline flagged 113 and the original delay risk model flagged 76. Each rule selected 1,069 orders over 55 active days.

Compare the estimated length of each trip with the time left. A long journey with a tight promise goes first. A flagged order is one the team would have selected that later arrived late. These results concern express shipping at approval, before any courier updates.

**Next step** Compare the three dispatch rules at the number of upgrades your team can afford.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Monthly comparison in SQL](../warehouse/policy_report.sql)

## DD-02 · What changed in August?

*Replay finding*

Travel time stayed ahead at 20 slots per day. In July, it flagged 57 late deliveries and earliest deadline flagged 27. From 1 to 26 August, travel time flagged 98 and earliest deadline flagged 86. The original risk model flagged 49 in July and 27 in August.

The late rate rose from 193 of 5,923 approvals in July to 406 of 6,248 in August. In São Paulo state, deadlines beat travel time 77 to 61 in August. The monthly mix of orders changed.

**Next step** Split the results by destination and compare the promised windows before changing the dispatch rule.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Monthly policy results](../README.md#what-changed-in-august)

## DD-03 · Which routes in São Paulo need attention?

*Replay finding*

For orders going to São Paulo state, the late rate rose from 3.4% in July to 9.6% over 1–26 August. Other states combined rose from 3.1% to 3.5%. The destination code SP refers to the state.

Of the 383 late deliveries to São Paulo, 339 also shipped from there. This local route handled 4,328 orders. Its volume makes it a useful place to investigate, but the records do not establish which carrier or process caused the delay.

**Next step** Open the São Paulo group, export its late orders and compare SP-to-SP transit times with the promised windows.

[Segments](https://casperluket.github.io/DelayDesk/#segments) · [Destination breakdown](../README.md#where-would-you-investigate-first)

## DD-04 · Why are some sellers and categories missing?

*Method*

The segment report shows groups with at least 30 orders across the full replay. A low-volume seller with one late shipment can have a very high late rate. The minimum keeps such small samples out of the ranking.

At that cutoff, 82 of 1,577 sellers qualify, covering 41.4% of orders. The same rule keeps 45 categories and 22 destination states. Monthly rates require 30 orders in that month. These display thresholds do not establish statistical significance.

**Next step** Raise the minimum to 50 or 100 orders and check how much of the market the comparison still covers.

[Segments](https://casperluket.github.io/DelayDesk/#segments) · [Group counts and cutoffs](../warehouse/segment_report.sql)

## DD-05 · Can the forecast support a spending decision?

*Replay finding*

At 20 slots per day the original risk forecast estimated 131.3 delays in the travel time queue and 155 arrived late. It forecast 59.3 for earliest deadline against 113 recorded. In its own delay risk queue it forecast 175.5 against 76 recorded.

Expected and observed delays can differ because the forecast adds the predicted probabilities for the selected orders. It can overestimate risk in one queue and underestimate it in another. This gap can reverse a spending decision.

**Next step** Switch between recorded delays and the model forecast under the same cost assumptions.

[Budget](https://casperluket.github.io/DelayDesk/#budget) · [Queue forecasts in SQL](../warehouse/models/marts/mart_daily_policy.sql)

## DD-06 · When does faster shipping break even?

*Cost scenario*

Suppose an upgrade costs R$ 4 and a late delivery costs R$ 80. With 20 daily slots and a R$ 100 daily limit, each queue spends R$ 4,276 across the replay. Every fast-track has a cost, including orders that arrive on time.

To break even, faster shipping would need to prevent about 34.5% of the 155 delays in the travel time queue, 47.3% of the 113 delays in the deadline queue or 70.3% of the 76 delays in the original risk queue. At 50% prevention, estimated net benefits are +R$ 1,924, +R$ 244 and −R$ 1,236 respectively. Costs and prevention rates are assumptions.

**Next step** Replace the example amounts with a carrier quote and a documented loss per late order. Merchandise value is a poor proxy for that loss.

[Budget](https://casperluket.github.io/DelayDesk/#budget) · [Break-even calculation](../web/src/budget.ts)

## DD-07 · How can we measure prevented delays?

*Dispatch guidance*

The historical data cannot tell us how many delays faster shipping would have prevented. To measure actual savings, design a pilot before paying for a wider rollout.

Select eligible orders under a fixed rule, then randomly assign them to faster or standard shipping. Keep the original promised dates. Compare late rates across the two groups, record extra freight spend and report uncertainty around the difference. Check whether control orders lost capacity because of the pilot.

**Next step** Agree on a primary outcome, a spending limit and a stop date before the first assignment.

[Budget](https://casperluket.github.io/DelayDesk/#budget) · [Assumptions behind the scenario](../README.md#would-faster-shipping-pay-for-itself)

## DD-08 · What counts as a late delivery?

*Method*

An order is late if it arrives after the promised calendar date. A parcel delivered on the promised day counts as on time, even if it arrives in the evening. A parcel arriving the next day is one day late.

The delay refers to delivery to the customer. Dispatch and carrier pickup can help investigate a problem, but neither event determines the final label. Total days late adds only positive delays, so early arrivals cannot offset missed promises.

**Next step** Reveal outcomes and open an order to compare its promised and actual delivery dates.

[Planner](https://casperluket.github.io/DelayDesk/#planner) · [Delivery dates and labels](../warehouse/models/staging/stg_deliveries.sql)

## DD-09 · What did the model know at approval?

*Method*

At approval, two XGBoost models estimate typical and slower journeys. The travel time ranking combines these estimates with recent route times and divides by the time left. Inputs include order details, freight, postal areas, approximate distance, approval timing and past trips completed before approval.

The travel time models trained on 76,804 receipts observed before July. The original delay risk model used 63,352 earlier orders and 6,327 May orders for calibration. Neither ranking sees later pickup scans or the order’s eventual arrival time.

**Next step** When adding a feature, verify the timestamp at which a dispatcher could first have seen it.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Feature preparation and time cutoffs](../pipeline/data.py)

## DD-10 · Which orders were excluded?

*Method*

The replay covers 12,171 of 12,661 approvals between 1 July and 26 August 2018. It excludes 242 orders without a completed delivery, 3 missing delivery dates, 34 deliveries recorded before approval, 1 invalid promise and 210 orders involving multiple sellers.

Each excluded order counts once. The historical cohort requires a completed delivery. At approval a live team would not know which orders would later be cancelled. This selection can bias estimates of live performance.

**Next step** Track cancellations and unresolved orders separately when validating the queue on current traffic.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Order eligibility rules](../pipeline/orders.sql)

## DD-11 · How do daily capacity and ties work?

*Method*

Each approval date has a separate queue with 1 to 50 available slots. Travel time puts the largest ratio of trip length to time left first. Delay risk puts the highest predicted probability first. Earliest deadline puts the closest promised date first. When risk scores, travel time ratios or deadlines are identical, the lower order code wins the tie.

A quiet day can leave unused slots. Capacity does not roll over to the next day. In the budget simulator, spending can further limit the number of upgrades to the whole orders the daily amount can buy.

**Next step** Change the capacity slider and compare the resulting order codes under each rule.

[Planner](https://casperluket.github.io/DelayDesk/#planner) · [Queue ranking in SQL](../warehouse/models/marts/fct_dispatch.sql)

## DD-12 · How many delays would a random queue catch?

*Method*

A random selection benchmark shows what to expect by chance. Random selection would flag about 47 late orders on average at a limit of 20 orders per day. Travel time flagged 155, earliest deadline flagged 113 and the original risk model flagged 76.

For each date, multiply the number of late deliveries by the share of orders the team can select that day. Sum these daily expectations before rounding. This respects changes in volume and leaves unused capacity on quiet days.

**Next step** Compare the random baseline with both rules at the same daily limit.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Daily baseline calculation](../api/dispatch.py)

## DD-13 · When should we contact a seller?

*Dispatch guidance*

Start with enough orders to judge a pattern. Seller 664C29A9 had 25 late deliveries among 136 orders. The split matters. There were 24 late orders out of 71 in July and just 1 out of 65 in August.

An all-period ranking can obscure a recent improvement. Compare the mix of destinations and promised dates before attributing a delay to the seller. Review order-level handoff timestamps with the operations team before escalating.

**Next step** Search for the seller code in Segments and check both monthly counts before reaching out.

[Segments](https://casperluket.github.io/DelayDesk/#segments) · [Monthly segment calculation](../warehouse/segment_report.sql)
