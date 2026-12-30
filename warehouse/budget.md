# What is the next upgrade worth?

A dispatcher can pay for up to 20 upgrades per day. Should the team always use every slot?

[Open the simulator](https://casperluket.github.io/DelayDesk/#budget) with the example budget of R$ 100 a day. Each upgrade costs R$ 4. Suppose a late order costs R$ 80 and an upgrade prevents half of delays. At 10% delay risk, the expected benefit is exactly R$ 4. The value rule only upgrades orders above that threshold.

## What happens over 55 dispatch days?

All four rules face the same daily limits. The travel time, deadline and risk queues fill as many slots as possible. The value queue can stop early. The amounts below are estimates relative to standard delivery.

| Priority | Upgrades | Spend | Late deliveries in queue | Net using recorded delays | Net using forecasts |
| --- | ---: | ---: | ---: | ---: | ---: |
| Travel time | 1,069 | R$ 4,276 | 155 | +R$ 1,924.00 | +R$ 977.51 |
| Earliest deadline | 1,069 | R$ 4,276 | 113 | +R$ 244.00 | −R$ 1,902.06 |
| Delay risk | 1,069 | R$ 4,276 | 76 | −R$ 1,236.00 | +R$ 2,742.93 |
| Expected value | 919 | R$ 3,676 | 71 | −R$ 836.00 | +R$ 2,858.38 |

Skipping 150 upgrades cuts spending by R$ 600. Five of those orders arrived late. At the assumed prevention rate, leaving them out gives up R$ 200 of potential benefit. That improves the risk queue’s estimated result by R$ 400, but the value queue still falls short of breaking even.

The model expected 163.4 delays among those 919 orders. Only 71 arrived late. The gap explains why the same spending plan looks profitable under **Model forecast** and loses money under **Recorded delays**. Switching views keeps the selected orders fixed. The [model audit](https://casperluket.github.io/DelayDesk/#audit) examines how forecasts held up across months and training cutoffs.

<details>
<summary>Compare the break-even points in the simulator</summary>

[![Estimated net benefit for four queues as the share of delays prevented changes](https://casperluket.github.io/DelayDesk/budget.png?v=7)](https://casperluket.github.io/DelayDesk/#budget)

</details>

## When an expensive order goes first

Consider a different compensation policy. Alongside the R$ 80 fixed loss, each delay now costs an extra 20% of merchandise value. [Try this scenario](https://casperluket.github.io/DelayDesk/#budget?share=20) and open **#FB719725** in the expected value queue for 1 August.

[![Expected value calculation and risk breakdown for the first order on 1 August](https://casperluket.github.io/DelayDesk/value.png?v=7)](https://casperluket.github.io/DelayDesk/#budget?share=20)

The order was worth R$ 2,338.08. Its 14.2157% delay risk ranked 17th, but the larger potential loss put it first by expected value.

```text
Loss if late     = R$ 80 + 20% × R$ 2,338.08 = R$ 547.616
Expected net     = 14.2157% × R$ 547.616 × 50% − R$ 4 ≈ R$ 34.92
```

[Check the arrival](https://casperluket.github.io/DelayDesk/#order/FB719725). This order actually arrived six days early. A positive estimate can still lead to an unnecessary upgrade.

The change also affects the comparison between months. With this 20% assumption and recorded arrivals, the value rule has the highest estimate in [July](https://casperluket.github.io/DelayDesk/#budget?share=20&period=july) at R$ 1,339.02. In [August](https://casperluket.github.io/DelayDesk/#budget?share=20&period=august), the deadline rule leads at R$ 2,339.51 against R$ 970.75 for expected value. A full-period total hides that reversal.

## How to read the decision

- **Fast-track** means the expected benefit exceeds the fee and the order fits both limits.
- **No gain** means the expected benefit is at most the fee. The comparison uses full precision.
- **Budget** or **Capacity** identifies the limit that keeps an otherwise worthwhile order out. If they bind together, the table shows capacity.

The simulator treats each approval date as a batch. It ranks orders using the information available at approval and breaks ties by order code. Every upgrade takes one slot and costs the same amount. Under those assumptions, replacing a selected order with a higher positive expected return always improves the forecast. This is why sorting suffices. Fees that vary by shipment would require a different allocation method.

The chart holds the displayed queues fixed while varying the share of delays prevented. Each break-even point is the share needed to recover that queue’s spend. Moving the prevention slider changes the planning assumption and rebuilds the value queue. The deadline and risk rules keep filling affordable slots.

Use **Copy link** to share the inputs, period and inspection date. **Export CSV** saves the comparison. **Decisions CSV** gives the full daily ranking and reasons without delivery outcomes.

## Reproduce the numbers

After [building the warehouse](README.md#build-locally), run [budget_report.sql](budget_report.sql). Edit the settings at the top to change the date window and budget. Use fractions for `value_share` and `prevention`. For example, `0.20` means 20%. The SQL ranks orders from the dispatch table before joining deliveries. It reports both estimates side by side, including a zero row for a rule that selects nothing.

The [browser calculation](../web/src/budget.ts) uses integer cents for the spending limit and fee, retains the six decimals in the risk score and rounds the total avoided loss to cents before subtracting spend. Monthly figures can differ from the combined total by a cent.

The historical sample covers eligible, completed, single-seller orders. Actual compensation costs and the effect of faster shipping are unknown. Before funding a rollout, [run a pilot](https://casperluket.github.io/DelayDesk/#playbook/DD-07) to measure both.
