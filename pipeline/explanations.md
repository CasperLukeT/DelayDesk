# Why did these orders get different scores?

On 1 August, two orders competed for the same 20 dispatch slots. Both were approved before their deadlines. The queues disagreed about which one to send first.

| Order | Risk | Rank by risk | Rank by deadline | Arrival |
| --- | ---: | ---: | ---: | --- |
| [Bahia to Maranhão](https://casperluket.github.io/DelayDesk/#order/12D7E2A5) | 27.0% | 1 | 231 | 12 days early |
| [Within São Paulo](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20) | 7.3% | 112 | 3 | 5 days late |

The São Paulo order was due the next day. Typical transit on that route was about four days. The tight deadline raised the estimate, but the model also gave considerable weight to the relatively short trip. Its final score came close to the model baseline.

[![Score breakdown for the São Paulo order](https://casperluket.github.io/DelayDesk/order.png?v=4)](https://casperluket.github.io/DelayDesk/#order/98A99076/deadline/20)

The scores describe risk under the historical shipping process. To learn whether faster shipping actually changes arrivals, the team would need a [pilot](https://casperluket.github.io/DelayDesk/#playbook/DD-07).

## Reading the chart

Open an order to see which rules would put it on the truck. The first four bars show what moved the forecast most. Longer bars mean a larger change in the model’s score. Select a row for an explanation.

Choose **See the numbers** to compare the six largest contributions by absolute SHAP value. **Show all 12 inputs** includes even the smallest effects.

- **Odds** shows a multiplier. A delay probability of 20% corresponds to odds of 1 to 4, or one late delivery for every four on-time deliveries. Doubling those odds gives 2 to 4, or a probability of about 33%.
- **SHAP** shows signed contributions in log-odds. Add all 12 to the baseline, then convert the result to a probability. Purple raises the forecast and green lowers it.
- **Reveal outcome** shows the recorded arrival for that order. Shared links open with the outcome hidden and preserve the dispatch rule and daily limit.

The [feature pipeline](data.py) measures transit from approval to customer delivery. It uses up to 100 earlier deliveries on the same pair of states. With fewer than 12, it falls back to the destination state. Seller history needs five deliveries. Missing information can carry a contribution because the tree learns which branch to take when a value is absent.

The delivery buffer subtracts typical transit from the time left until the promised day ends, measured from the approval hour. A negative buffer means the typical trip would run late. Transit, buffer and the promised window are related inputs. Their contributions describe how this model arrived at a forecast. Changing one field in isolation may be impossible in practice.

## From the tree to the displayed probability

The [explanation builder](explain.py) uses the [same calibrated XGBoost model](model.py) as the planner. Native TreeSHAP returns one contribution per input and a shared reference value on the raw tree margin. The logistic calibration fitted on May orders applies a slope and an intercept.

```text
baseline = intercept + slope × tree reference
contribution = slope × raw TreeSHAP value
z = baseline + sum of all contributions
probability of delay = 1 / (1 + exp(-z))
```

The baseline corresponds to a risk of 7.2%. It is a model reference, distinct from the recorded late rate. For the Maranhão order, the 12 contributions sum to +1.566373. Adding the baseline of −2.5616237 gives −0.9952507, or a 26.99% delay probability. The typical transit contribution of +0.645368 multiplies the odds by about 1.91.

The builder verifies every reconstructed score against the planner to within 0.000001 probability units. It saves contributions to six decimal places and input values to at most two. The public demo loads a month of explanations when the first order is opened. FastAPI returns one order at a time through [the explanations endpoint](http://127.0.0.1:8000/api/v1/explanations/12D7E2A5).

## What if the trip takes longer than usual?

A median can hide occasional slow trips. We tried one extra input, the time left after allowing for the 90th percentile of past transit times. The comparison uses the [six earlier monthly fits](benchmark.md#would-the-same-choice-have-worked-earlier), the same delivery cutoffs and the same 20 slots per day. Each column counts selected orders that later arrived late.

| 2018 approvals | XGBoost refit | With the extra buffer |
| --- | ---: | ---: |
| January | 76 | 77 |
| February | 173 | 172 |
| March | 223 | 240 |
| April | 83 | 91 |
| May | 86 | 88 |
| June | 22 | 24 |
| **Total** | **663** | **692** |

The extra input found 29 more delays across 3,545 slots. Precision rose from 18.70% to 19.52% and the Brier score fell from 0.07804 to 0.07791. March alone accounted for 17 of the 29 extra hits. The simpler logistic model still caught 708 on these same dates.

This is an exploratory comparison. The planner retains its original scores. A next step would be to collect new orders and evaluate the proposed change prospectively.

## Reproduce the analysis

From the repository root, follow the [dataset setup](../README.md#rebuild-the-dataset), then run

```sh
python pipeline/explain.py data/raw/olist.zip --check
python pipeline/transit_study.py data/raw/olist.zip
```

The [monthly files](../web/public/explanations) are derived from the [Olist dataset](../README.md#data-credits) under the same terms.
