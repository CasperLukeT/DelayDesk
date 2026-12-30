# Dispatch playbook

A shift lead has to decide which orders to prioritise, when to investigate a route and whether faster shipping is worth the cost. These notes use the July and August 2018 [Olist replay](https://casperluket.github.io/DelayDesk/). The guidance is a proposal for this case study. Olist did not supply operating policies or intervention costs.

[Search the playbook](https://casperluket.github.io/DelayDesk/#playbook) or use a note number to share the evidence behind a decision.

## DD-01 · Which orders should go first?

*Dispatch guidance*

Start with the earliest promised delivery date. At 20 slots per day, that rule flagged 113 of the 599 late deliveries. Ranking by predicted delay risk flagged 76. Each rule selected 1,069 orders over 55 active days.

Keep the risk model running alongside the deadline rule. The lead changed between July and August, so the decision needs a regular review. A flagged order is one the team would have selected that later arrived late.

**Next step** Compare both queues at the capacity your team can actually handle.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Monthly comparison in SQL](../warehouse/policy_report.sql)

## DD-02 · What changed in August?

*Replay finding*

In July, the model caught 49 late deliveries and the deadline rule caught 27. From 1 to 26 August the model caught 27 and earliest deadline caught 86. Both queues had up to 20 slots each day.

The underlying late rate rose from 193 of 5,923 approvals in July to 406 of 6,248 in August. A higher daily risk score alone cannot explain why the ranking reversed. The two periods differ in length and order mix.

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

At 20 slots per day, the model forecast 175.5 delays among the orders it ranked highest. Only 76 actually arrived late. For the earliest-deadline queue, the model forecast 59.3 delays and 113 arrived late.

The forecast adds the predicted probabilities for the selected orders. It can look convincing across the full population while overestimating risk in one queue and underestimating it in the other. That gap can reverse a budget decision.

**Next step** Switch between recorded delays and the model forecast under the same cost assumptions.

[Budget](https://casperluket.github.io/DelayDesk/#budget) · [Queue forecasts in SQL](../warehouse/models/marts/mart_daily_policy.sql)

## DD-06 · When does faster shipping break even?

*Cost scenario*

Suppose an upgrade costs R$ 4 and a late delivery costs R$ 80. With 20 daily slots and a R$ 100 daily limit, either policy spends R$ 4,276 across the replay. Every fast-track has a cost, including orders that arrive on time.

For an upgrade to pay for itself, faster shipping would need to prevent about 47.3% of the 113 delays in the deadline queue or 70.3% of the 76 delays in the risk queue. At 50% prevention, the estimated net benefits are +R$ 244 and −R$ 1,236 respectively. The costs and prevention rate are assumptions.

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

XGBoost uses the promised window, approval timing, order contents, freight, approximate distance and typical transit times for the seller and route. The historical features use only deliveries completed before that order was approved.

The model trained on 63,352 earlier orders. Another 6,327 May orders were used to calibrate its probabilities before the July replay. An order’s eventual arrival time and delay are kept out of its features. A score estimates risk under the historical process. Measuring the effect of an upgrade requires a separate study.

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

Each approval date has a separate queue with 1 to 50 available slots. Delay risk puts the highest predicted probability first. Earliest deadline puts the closest promised date first. If two orders have the same risk or deadline, the lower order code wins the tie.

A quiet day can leave unused slots. Capacity does not roll over to the next day. In the budget simulator, spending can further limit the number of upgrades to the whole orders the daily amount can buy.

**Next step** Change the capacity slider and compare the resulting order codes under each rule.

[Planner](https://casperluket.github.io/DelayDesk/#planner) · [Queue ranking in SQL](../warehouse/models/marts/fct_dispatch.sql)

## DD-12 · How many delays would a random queue catch?

*Method*

Random selection would flag about 47 late orders on average at a limit of 20 orders per day. The observed counts were 76 for the model and 113 for earliest deadline.

For each date, multiply the number of late deliveries by the share of orders the team can select that day. Sum these daily expectations before rounding. This respects changes in volume and leaves unused capacity on quiet days.

**Next step** Compare the random baseline with both rules at the same daily limit.

[Performance](https://casperluket.github.io/DelayDesk/#performance) · [Daily baseline calculation](../api/dispatch.py)

## DD-13 · When should we contact a seller?

*Dispatch guidance*

Start with enough orders to judge a pattern. Seller 664C29A9 had 25 late deliveries among 136 orders. The split matters. There were 24 late orders out of 71 in July and just 1 out of 65 in August.

An all-period ranking can obscure a recent improvement. Compare the mix of destinations and promised dates before attributing a delay to the seller. Review order-level handoff timestamps with the operations team before escalating.

**Next step** Search for the seller code in Segments and check both monthly counts before reaching out.

[Segments](https://casperluket.github.io/DelayDesk/#segments) · [Monthly segment calculation](../warehouse/segment_report.sql)
