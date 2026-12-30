import { useMemo } from 'react'
import { ChartSpline, Download, History, RotateCcw, SlidersHorizontal, TrendingUp } from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import PageIntro from './PageIntro'
import { Capacity, Slider } from './Controls'
import CopyLink from './CopyLink'
import { format, money, percent, periods, type Period, type Replay } from './domain'
import {
  asCents, avoidedLoss, compareBudget, defaults, dispatchDays, exportBudget, lateIds, priceDays, rules, terms,
  type Estimate, type Scenario,
} from './budget'
import { budgetPath, requestedBudget } from './budgetLink'
import ValueQueue from './ValueQueue'
import './budget.css'

const colors = { transit: '#86c9ff', deadline: 'var(--deadline)', risk: 'var(--risk)', value: 'var(--mint)' }
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const netLabel = (cents: number) => (cents < 0 ? '−' : cents > 0 ? '+' : '') + money(Math.abs(cents) / 100, 2)

function threshold(row: Estimate) {
  if (!row.selected) return 'No orders selected'
  if (!row.spend) return 'No extra shipping cost'
  return row.breakEven <= 1 ? 'Break-even at ' + percent(row.breakEven) : 'Cannot break even'
}

function NetChart({ results, prevention, period, select }: {
  results: Estimate[], prevention: number, period: Period, select: (period: Period) => void
}) {
  const curve = Array.from({ length: 101 }, (_, rate) => ({
    rate,
    ...Object.fromEntries(results.map(row => [row.policy, avoidedLoss(row.exposure, rate) - row.spend])),
  }))
  return <section className="network net-chart" aria-label="Estimated net benefit">
    <div className="panel-header">
      <h2><TrendingUp size={19} />Estimated net benefit</h2>
      <div className="budget-period" role="group" aria-label="Dispatch period">
        {(Object.keys(periods) as Period[]).map(key => <button key={key} aria-pressed={period === key}
          onClick={() => select(key)}>{periods[key]}</button>)}
      </div>
    </div>
    <div className="net-values" aria-live="polite">
      {results.map(row => <div key={row.policy} style={{ color: colors[row.policy] }}>
        <span><i />{rules[row.policy]}</span>
        <strong title={netLabel(row.net)}>{Math.abs(row.net) < 1_000_000 ? netLabel(row.net) :
          (row.net < 0 ? '−' : '+') + 'R$ ' + compact.format(Math.abs(row.net) / 100)}</strong>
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
          {results.map(({ policy }) => <Line key={policy} dataKey={policy} name={rules[policy]}
            stroke={colors[policy]} strokeWidth={2.8} dot={false} isAnimationActive={false}
            strokeDasharray={policy === 'value' ? '7 4' : undefined} />)}
          {results.map(row => <ReferenceDot key={row.policy} x={prevention} y={row.net}
            fill={colors[row.policy]} stroke="#212345" strokeWidth={2} r={5.5} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>}
    {results[0].selected > 0 && <p>Share of delays prevented, holding these queues fixed</p>}
  </section>
}

function Amount({ label, value, change }: { label: string, value: string, change: (amount: string) => void }) {
  return <label className="budget-field field-name">
    {label}
    <span>R$<input aria-label={label} inputMode="decimal" value={value} maxLength={12}
      aria-invalid={asCents(value) === null} onChange={event => change(event.target.value.replace(',', '.'))} /></span>
  </label>
}

function Breakdown({ report, scenario, capacity, dates }: {
  report: ReturnType<typeof compareBudget>, scenario: Scenario, capacity: number, dates: string[]
}) {
  const { results, added, skipped } = report
  const path = budgetPath(scenario, capacity)
  const { basis } = scenario
  const [, , risk, value] = results
  const saved = (risk.spend - value.spend) / 100
  return <section className="panel queue budget-report" aria-label="Cost breakdown">
    <div className="panel-header">
      <h2>Cost breakdown</h2>
      <div className="budget-tools">
        <CopyLink key={path} path={path} label="Scenario link" />
        <button className="secondary" onClick={() => exportBudget(results, scenario, capacity, dates)}>
          <Download size={15} />Export CSV
        </button>
      </div>
    </div>
    <div className="table-wrap">
      <table aria-label="Estimated costs by policy">
        <thead><tr>
          <th>Policy</th><th>Fast-tracks</th>
          <th className={basis === 'recorded' ? 'active' : ''}>Recorded delays</th>
          <th className={basis === 'forecast' ? 'active' : ''}>Forecast delays</th>
          <th>Avoided loss</th><th>Spend</th><th>Net benefit</th>
        </tr></thead>
        <tbody>{results.map(row => <tr key={row.policy}>
          <td><i className={'policy-key key-' + row.policy} />{rules[row.policy]}</td>
          <td data-label="Fast-tracks">{format(row.selected)}</td>
          <td data-label="Recorded delays" className={basis === 'recorded' ? 'active' : ''}>{row.recorded}</td>
          <td data-label="Forecast delays" className={basis === 'forecast' ? 'active' : ''}>{row.forecast.toFixed(1)}</td>
          <td data-label="Avoided loss">{money(row.avoided / 100, 2)}</td>
          <td data-label="Spend">{money(row.spend / 100, 2)}</td>
          <td data-label="Net benefit">{netLabel(row.net)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="cost-note">
      {risk.selected > 0 && <strong>{added || skipped
        ? <>Compared with the risk queue, the expected value rule {added > 0 && <>
          replaces {format(added)} {added === 1 ? 'order' : 'orders'}{skipped > 0 && ' and '}</>}
          {skipped > 0 && <>leaves {format(skipped)} {skipped === 1 ? 'slot' : 'slots'} open</>}.{' '}
          {saved > 0 ? <>It spends {money(saved, 2)} less.</> : 'Spend stays the same.'}</>
        : 'Expected value and delay risk select the same orders.'}</strong>}
      <p>{basis === 'recorded' ? 'Only recorded late deliveries count toward avoided loss.' :
        'Each order’s risk weights its potential loss.'} We apply the assumed prevention rate, then subtract every
        fast-track fee. Switching the estimate leaves the queues unchanged. Olist did not measure the effect of faster shipping.
        {risk.selected > 0 && results.every(row => row.net <= 0) && ' No queue improves on keeping all orders on standard delivery.'}{' '}
        <a href="https://github.com/CasperLukeT/DelayDesk/blob/main/warehouse/budget.md" target="_blank" rel="noreferrer">
          See the calculation and SQL
        </a>
      </p>
    </div>
  </section>
}

export default function BudgetView({ days, capacity, setCapacity, scenario, setScenario }: {
  days: Replay['days'], capacity: number, setCapacity: (n: number) => void,
  scenario: Scenario, setScenario: (scenario: Scenario) => void
}) {
  const { basis, prevention, share, period } = scenario
  const batches = useMemo(() => dispatchDays(days, period), [days, period])
  const dates = Object.keys(batches)
  const inputs = terms(scenario, capacity)
  const fixed = inputs?.loss ?? null
  const prices = useMemo(() => fixed === null ? null : priceDays(batches, fixed, share), [batches, fixed, share])
  const late = useMemo(() => lateIds(batches), [batches])
  const report = prices && inputs ? compareBudget(prices, inputs, basis, late) : null

  function update(changes: Partial<Scenario>, slots = capacity) {
    const next = { ...scenario, ...changes }
    setScenario(next)
    setCapacity(slots)
    if (terms(next, slots)) {
      history.replaceState(null, '', budgetPath(next, slots))
    }
  }

  function choosePeriod(period: Period) {
    const available = dispatchDays(days, period)
    const day = available[scenario.day] ? scenario.day : Object.keys(available)[0]
    update({ period, day })
  }

  return <>
    <PageIntro title="Budget simulator" lead={<>
      Would faster shipping pay for itself? Try different costs across <strong>{dates.length} days</strong>.
    </>}>
      <div className="segments budget-basis" role="group" aria-label="Estimate based on">
        <button aria-pressed={basis === 'recorded'} onClick={() => update({ basis: 'recorded' })}>
          <History size={16} />Recorded delays
        </button>
        <button aria-pressed={basis === 'forecast'} onClick={() => update({ basis: 'forecast' })}>
          <ChartSpline size={16} />Model forecast
        </button>
      </div>
    </PageIntro>
    {requestedBudget(days) === null && <p className="invalid-scenario" role="alert">
      This link contains an invalid setting. Showing the default scenario.
    </p>}
    <div className="planner-grid budget-layout">
      {report ? <NetChart results={report.results} prevention={prevention} period={period} select={choosePeriod} />
        : <div className="panel invalid-budget" role="alert">
          Enter an amount from R$ 0 to R$ 99,999.99 with up to two decimal places in each field.
        </div>}
      <section className="panel assumptions">
        <div className="panel-header">
          <h2><SlidersHorizontal size={18} />Assumptions</h2>
          <button className="plain" onClick={() => update(defaults, 20)}>
            <RotateCcw size={14} />Reset
          </button>
        </div>
        <Capacity capacity={capacity} setCapacity={n => update({}, n)} />
        <div className="budget-amounts">
          <Amount label="Daily spend limit" value={scenario.daily} change={daily => update({ daily })} />
          <Amount label="Cost per fast-track" value={scenario.cost} change={cost => update({ cost })} />
          <Amount label="Fixed loss per delay" value={scenario.loss} change={loss => update({ loss })} />
          <Slider label="Add a share of order value" min={0} max={100} value={share}
            display={share + '%'} change={share => update({ share })} />
        </div>
        <Slider label="Share of delays prevented" min={0} max={100} value={prevention}
          display={prevention + '%'} change={prevention => update({ prevention })} />
        {report && <p role="status">
          Up to <strong>{report.limit}</strong> per day · <strong>{format(report.results[0].selected)}</strong> available slots
        </p>}
      </section>
    </div>
    {report && prices && inputs && <>
      <Breakdown report={report} scenario={scenario} capacity={capacity} dates={dates} />
      <ValueQueue orders={prices[scenario.day].value} scenario={scenario}
        inputs={inputs} dates={dates} selectDay={day => update({ day })} />
    </>}
  </>
}
