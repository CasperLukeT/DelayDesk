import { useMemo } from 'react'
import { ChartSpline, Download, History, RotateCcw, SlidersHorizontal, TrendingUp } from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Capacity, Slider } from './Controls'
import { dateLabel, format, money, percent, policies, type Replay } from './domain'
import {
  asCents, avoidedLoss, dailyLimit, defaults, estimate, evaluateQueues, exportBudget,
  type Estimate, type Scenario,
} from './budget'
import './budget.css'

const colors = { deadline: '#6cf2d5', risk: '#c4aeff' }
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const netLabel = (cents: number) => (cents < 0 ? '−' : cents > 0 ? '+' : '') + money(Math.abs(cents) / 100, 2)

function threshold(row: Estimate) {
  if (!row.selected) return 'No orders selected'
  if (!row.spend) return 'No extra shipping cost'
  return row.breakEven <= 1 ? 'Break-even at ' + percent(row.breakEven) : 'Cannot break even'
}

function NetChart({ results, prevention, period }: {
  results: Estimate[], prevention: number, period: string
}) {
  const curve = Array.from({ length: 101 }, (_, rate) => ({
    rate,
    ...Object.fromEntries(results.map(row => [row.policy, avoidedLoss(row.preventable, rate) - row.spend])),
  }))
  return <section className="network net-chart" aria-label="Estimated net benefit">
    <div className="panel-header">
      <h2><TrendingUp size={19} />Estimated net benefit</h2>
      <span>{period}</span>
    </div>
    <div className="net-values" aria-live="polite">
      {results.map(row => <div key={row.policy} style={{ color: colors[row.policy] }}>
        <span><i />{policies[row.policy]}</span>
        <strong>{netLabel(row.net)}</strong>
        <small>{threshold(row)}</small>
      </div>)}
    </div>
    {!results[0].selected ? <div className="no-curve">
      The daily limit won’t cover one fast-track. Raise it or reduce the cost per order.
    </div> : <div className="curve">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={curve} margin={{ left: 0, right: 18, top: 10, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#ffffff1f" />
          <XAxis dataKey="rate" type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]}
            tickFormatter={rate => rate + '%'} tickMargin={10} tickLine={false} axisLine={false} stroke="#c3c6e2" />
          <YAxis tickFormatter={value => 'R$ ' + compact.format(value / 100)} width={78} tickMargin={8}
            tickLine={false} axisLine={false} stroke="#c3c6e2" />
          <ReferenceLine y={0} stroke="#c4c8eb" strokeDasharray="4 4" />
          <ReferenceLine x={prevention} stroke="#d3d6f6" />
          <Tooltip contentStyle={{ background: '#151732', border: '1px solid #444769', borderRadius: 10 }}
            labelFormatter={value => value + '% prevented'} formatter={value => netLabel(Number(value))}
            cursor={{ stroke: '#9799bf', strokeDasharray: '3 3' }} />
          {results.map(({ policy }) => <Line key={policy} dataKey={policy} name={policies[policy]}
            stroke={colors[policy]} strokeWidth={2.8} dot={false} isAnimationActive={false} />)}
          {results.map(row => <ReferenceDot key={row.policy} x={prevention} y={row.net}
            fill={colors[row.policy]} stroke="#212345" strokeWidth={2} r={5.5} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>}
    {results[0].selected > 0 && <p>Share of delays prevented</p>}
  </section>
}

function Amount({ label, value, change }: { label: string, value: string, change: (amount: string) => void }) {
  return <label className="budget-field field-name">
    {label}
    <span>R$<input aria-label={label} inputMode="decimal" value={value}
      aria-invalid={asCents(value) === null} onChange={event => change(event.target.value.replace(',', '.'))} /></span>
  </label>
}

export default function BudgetView({ days, capacity, setCapacity, scenario, setScenario }: {
  days: Replay['days'], capacity: number, setCapacity: (n: number) => void,
  scenario: Scenario, setScenario: (scenario: Scenario) => void
}) {
  const dates = Object.keys(days)
  const period = dateLabel(dates[0]) + ' – ' + dateLabel(dates[dates.length - 1], 0, true)
  const { basis, prevention } = scenario
  const cost = asCents(scenario.cost)
  const daily = asCents(scenario.daily)
  const loss = asCents(scenario.loss)
  const limit = daily === null || cost === null ? 0 : dailyLimit(capacity, daily, cost)
  const queues = useMemo(() => evaluateQueues(days, limit), [days, limit])
  const results = daily === null || cost === null || loss === null ? null
    : queues.map(queue => estimate(queue, scenario, cost, loss))

  return <>
    <div className="page-title">
      <div>
        <h1>Budget simulator</h1>
        <p>Would faster shipping pay for itself across {dates.length} dispatch days?</p>
      </div>
      <div className="segments budget-basis" role="group" aria-label="Estimate based on">
        <button aria-pressed={basis === 'recorded'} onClick={() => setScenario({ ...scenario, basis: 'recorded' })}>
          <History size={16} />Recorded delays
        </button>
        <button aria-pressed={basis === 'forecast'} onClick={() => setScenario({ ...scenario, basis: 'forecast' })}>
          <ChartSpline size={16} />Model forecast
        </button>
      </div>
    </div>
    <div className="planner-grid budget-layout">
      {results ? <NetChart results={results} prevention={prevention} period={period} />
        : <div className="panel invalid-budget" role="alert">
          Enter an amount from R$ 0 to R$ 99,999.99 with up to two decimal places in each field.
        </div>}
      <section className="panel assumptions">
        <div className="panel-header">
          <h2><SlidersHorizontal size={18} />Assumptions</h2>
          <button className="plain" onClick={() => { setScenario(defaults); setCapacity(20) }}>
            <RotateCcw size={14} />Reset
          </button>
        </div>
        <Capacity capacity={capacity} setCapacity={setCapacity} />
        <div className="budget-amounts">
          <Amount label="Daily spend limit" value={scenario.daily} change={daily => setScenario({ ...scenario, daily })} />
          <Amount label="Cost per fast-track" value={scenario.cost} change={cost => setScenario({ ...scenario, cost })} />
          <Amount label="Loss per late delivery" value={scenario.loss} change={loss => setScenario({ ...scenario, loss })} />
        </div>
        <Slider label="Share of delays prevented" min={0} max={100} value={prevention}
          display={prevention + '%'} change={prevention => setScenario({ ...scenario, prevention })} />
        {results && <p role="status">
          Up to <strong>{limit}</strong> per day · <strong>{format(results[0].selected)}</strong> orders in total
        </p>}
      </section>
    </div>
    {results && <section className="panel queue breakdown" aria-label="Cost breakdown">
      <div className="panel-header">
        <h2>Cost breakdown</h2>
        <button className="secondary" onClick={() => exportBudget(results, scenario, capacity, dates)}>
          <Download size={15} />Export CSV
        </button>
      </div>
      <div className="table-wrap">
        <table aria-label="Estimated costs by policy">
          <thead><tr>
            <th>Policy</th>
            <th className={basis === 'recorded' ? 'active' : ''}>Recorded delays</th>
            <th className={basis === 'forecast' ? 'active' : ''}>Forecast delays</th>
            <th>Avoided loss</th><th>Fast-track spend</th><th>Net benefit</th>
          </tr></thead>
          <tbody>{results.map(row => <tr key={row.policy}>
            <td>{policies[row.policy]}</td>
            <td className={basis === 'recorded' ? 'active' : ''}>{row.recorded}</td>
            <td className={basis === 'forecast' ? 'active' : ''}>{row.forecast.toFixed(1)}</td>
            <td>{money(row.avoided / 100, 2)}</td>
            <td>{money(row.spend / 100, 2)}</td>
            <td>{netLabel(row.net)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p>Multiply {basis === 'recorded' ? 'the number of late deliveries in each queue' :
        'the sum of predicted delay probabilities in each queue'} by the share prevented and the loss per delay.
        Subtract the cost of every fast-track, including on-time orders. The loss and prevention rate are assumptions.
        Olist did not measure the effect of faster shipping.</p>
    </section>}
  </>
}
