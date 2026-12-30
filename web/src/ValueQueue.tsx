import { useState } from 'react'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Download, ListOrdered } from 'lucide-react'
import { DayPicker } from './Controls'
import { Dialog } from './Dialog'
import { ScoreExplanation } from './OrderDetails'
import { orderPath } from './orderLink'
import { dateLabel, format, money, percent } from './domain'
import {
  dailyLimit, decision, expectedNet, exportDecisions, lossCents, netCents, valuePicks,
  type PricedOrder, type Scenario, type Terms,
} from './budget'

const size = 6

function netLabel(units: bigint) {
  const cents = netCents(units)
  const sign = cents < 0 ? '−' : cents > 0 ? '+' : ''
  if (cents !== 0 && Math.abs(cents) < .5) return (cents < 0 ? '> −' : '< +') + 'R$ 0.01'
  return sign + money(Math.abs(cents) / 100, 2)
}

function reason(choice: ReturnType<typeof decision>) {
  switch (choice) {
    case 'Fast-track': return 'This order has a positive expected return and fits both daily limits.'
    case 'No gain': return 'The expected loss avoided does not exceed the upgrade fee.'
    case 'Capacity': return 'Higher-ranked orders have taken all available slots.'
    case 'Budget': return 'The remaining budget cannot cover another upgrade.'
  }
}

function ValueDetails({ item, index, inputs, scenario, close }: {
  item: PricedOrder, index: number, inputs: Terms, scenario: Scenario, close: () => void
}) {
  const choice = decision(item, index, inputs)
  const loss = lossCents(item) / 100
  return <Dialog title={'Order #' + item.id} className="order-dialog" close={close}>
    <div className="order-body">
      <section className="network order-summary value-summary" aria-label="Expected value calculation">
        <div className="order-route">
          <h3>#{index + 1} by expected value</h3>
          <p>{dateLabel(scenario.day, 0, true)} · {item.from} → {item.to}</p>
        </div>
        <div className="order-score">
          <span>Expected net benefit</span>
          <strong>{netLabel(expectedNet(item, inputs))}</strong>
        </div>
        <dl>
          <div><dt>Order value</dt><dd>{money(item.value, 2)}</dd></div>
          <div><dt>Fixed loss</dt><dd>{money(inputs.loss / 100, 2)}</dd></div>
          <div><dt>Plus {scenario.share}% of value</dt><dd>{money(item.value * scenario.share / 100, 2)}</dd></div>
          <div><dt>Loss if late</dt><dd>{money(loss, 2)}</dd></div>
          <div><dt>× Delay risk</dt><dd>{(item.risk * 100).toFixed(4)}%</dd></div>
          <div><dt>× Share prevented</dt><dd>{inputs.prevention}%</dd></div>
          <div><dt>− Upgrade fee</dt><dd>{money(inputs.cost / 100, 2)}</dd></div>
        </dl>
        <div className="value-reason">
          <b>{choice}</b><p>{reason(choice)}</p>
        </div>
        <a href={orderPath(item.id, 'risk', inputs.capacity)} target="_blank" rel="noreferrer">
          Compare planner ranks <ArrowUpRight size={14} />
        </a>
      </section>
      <ScoreExplanation item={item} day={scenario.day} />
    </div>
  </Dialog>
}

export default function ValueQueue({ orders, scenario, inputs, dates, selectDay }: {
  orders: PricedOrder[], scenario: Scenario, inputs: Terms, dates: string[], selectDay: (day: string) => void
}) {
  const [page, setPage] = useState<{ day: string, offset: number | 'cutoff' }>({ day: scenario.day, offset: 0 })
  const offset = page.day === scenario.day ? page.offset : 0
  const setOffset = (offset: number | 'cutoff') => setPage({ day: scenario.day, offset })
  const [inspected, inspect] = useState<string>()
  const detail = orders.findIndex(item => item.id === inspected)
  const { daily, cost, capacity } = inputs
  const limit = Math.min(dailyLimit(capacity, daily, cost), orders.length)
  const chosen = valuePicks(orders, inputs).length
  const positive = orders.filter(item => expectedNet(item, inputs) > 0n).length
  const cutoff = Math.max(0, Math.min(chosen - size / 2, orders.length - size))
  const start = offset === 'cutoff' ? cutoff : offset
  const stop = Math.min(orders.length, start + size)
  const spent = cost * chosen
  const unused = daily - spent

  return <section className="panel queue value-queue" aria-label="Expected value queue">
    <div className="panel-header">
      <h2><ListOrdered size={20} />Expected value queue</h2>
      <div className="budget-tools">
        <DayPicker day={scenario.day} dates={dates} select={day => { setPage({ day, offset: 0 }); selectDay(day) }} />
        <button className="secondary export" aria-label="Export daily decisions" title="Export daily decisions"
          onClick={() => exportDecisions(orders, scenario, inputs)}>
          <Download size={15} /><span>Decisions CSV</span>
        </button>
      </div>
    </div>
    <p className="value-intro">Multiply delay risk by the loss if late and the share prevented, then subtract the fee.
      Only positive returns qualify. The highest estimates get the available slots.</p>
    <div className="value-strip">
      <div><span>Fast-tracks</span><b>{chosen} of {limit} {limit === 1 ? 'slot' : 'slots'}</b></div>
      <div><span>Above break-even</span><b>{positive} of {orders.length}</b></div>
      <div><span>Daily spend</span><b>{money(spent / 100, 2)}</b></div>
      <div><span>Budget left</span><b>{money(unused / 100, 2)}</b></div>
      {cutoff > 0 && <button className="secondary" onClick={() => setOffset(offset === 'cutoff' ? 0 : 'cutoff')}>
        {offset === 'cutoff' ? 'Back to top' : 'Show cutoff'}
      </button>}
    </div>
    <div className="table-wrap">
      <table aria-label="Daily decisions by expected value">
        <thead><tr>
          <th>Rank</th><th>Order</th><th>Order value</th><th>Loss if late</th>
          <th>Delay risk</th><th className="sorted">Expected net ↓</th><th>Decision</th>
        </tr></thead>
        <tbody>{orders.slice(start, stop).map((item, i) => {
          const index = start + i
          const choice = decision(item, index, inputs)
          const chosen = choice === 'Fast-track'
          return <tr key={item.id} onClick={() => inspect(item.id)}>
            <td>{index + 1}</td>
            <td><button className="order-link" aria-label={'Expected value for ' + item.id}>#{item.id}</button>
              <span className="mobile-rank">Rank {index + 1}</span></td>
            <td>{money(item.value, 2)}</td>
            <td>{money(lossCents(item) / 100, 2)}</td>
            <td>{percent(item.risk)}</td>
            <td>{netLabel(expectedNet(item, inputs))}</td>
            <td><span className={'status ' + (chosen ? 'on-time' : 'held')}>
              {chosen && <Check size={14} />}{choice}
            </span></td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <div className="pagination">
      <span>{format(start + 1)}–{format(stop)} of {format(orders.length)} orders</span>
      <span className="value-hint">Open an order to check the calculation and its risk score.</span>
      <div>
        <button aria-label="Previous orders" disabled={!start} onClick={() => setOffset(Math.max(0, start - size))}>
          <ChevronLeft size={17} />
        </button>
        <button aria-label="Next orders" disabled={stop === orders.length} onClick={() => setOffset(stop)}>
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
    {detail >= 0 && <ValueDetails key={orders[detail].id} item={orders[detail]} index={detail} inputs={inputs}
      scenario={scenario} close={() => inspect(undefined)} />}
  </section>
}
