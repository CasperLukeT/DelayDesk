import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, ChartBar, ChartSpline, ChevronDown, Download, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Capacity } from './Controls'
import { compare, format, percent, type Replay } from './domain'
import Snapshot from './Snapshot'
import {
  currentPeriod, exportAudit, models, periods, rules, widerRules,
  type AuditReport, type Model, type Period, type Queue, type Results, type Rule,
} from './auditData'
import './audit.css'

type Props = { data: Replay, capacity: number, setCapacity: (n: number) => void }
const method = 'https://github.com/CasperLukeT/DelayDesk/blob/main/pipeline/benchmark.md'

function Scorecard({ queue, results, period }: { queue: Queue, results: Results, period: Period }) {
  const order = Object.keys(rules) as Rule[]
  const peak = Math.max(...order.map(key => queue[key]))
  return <section className="network scorecard" aria-labelledby="audit-score">
    <h2 id="audit-score"><ChartBar size={20} />Late deliveries flagged</h2>
    <p>{period === 'all' ? '1 Jul – 26 Aug' : periods[period]} · {format(queue.slots)} slots per rule
      {' '}· {results.days} active days · {format(results.late)} late deliveries</p>
    <table aria-label="Queue results at equal capacity">
      <thead><tr><th>Dispatch rule</th><th>Flagged</th><th>Precision</th><th>Recall</th></tr></thead>
      <tbody>{order.map(key => <tr key={key} className={'rule-' + key}>
        <th scope="row">{rules[key]}</th>
        <td>
          <div className="audit-bar">
            <span><i style={{ width: percent(queue[key] / peak) }} /></span>
            <b>{key === 'random' ? queue[key].toFixed(1) : queue[key]}</b>
          </div>
        </td>
        <td>{percent(queue[key] / queue.slots)}</td>
        <td>{percent(queue[key] / results.late)}</td>
      </tr>)}</tbody>
    </table>
    <p>Travel time compares estimated trip length with the time left. Precision tells you how often a pick was late.
      Recall tells you how many of all late deliveries it caught.</p>
  </section>
}

function TieRange({ queue }: { queue: Queue }) {
  const best = Math.max(queue.transit, queue.planner, queue.refit, queue.logistic)
  const verdict = queue.low > best ? 'Even the lowest count beats the best model'
    : queue.high < best ? 'Even the highest count trails the best model'
    : 'This range includes the best model’s result'
  return <div className="tie-range" role="status">
    <h3>What if we break ties differently?</h3>
    <p>Orders tied for the last slot on {queue.ties} days. Depending on which went first, the deadline rule
      could flag <strong>{queue.low}–{queue.high} delays</strong>. {verdict} ({best}).</p>
  </div>
}

function ModelNotes({ model, report }: { model: Model, report: AuditReport }) {
  const { train, calibration } = report.windows
  if (model === 'planner') return <p>The original model used completed deliveries. Of those,
    {' '}{train.pending} training orders and {calibration.pending} calibration orders arrived after
    their respective cutoffs. Their eventual delivery status was still unknown.</p>
  if (model === 'refit') return <p>The same XGBoost settings, using only deliveries recorded before
    each cutoff. That leaves {format(train.observed)} training and {format(calibration.observed)} calibration
    orders, including {train.added} with both a delivery timestamp and a cancelled status.</p>
  const odds = (value: number) => percent(Math.abs(Math.exp(value) - 1))
  const { window_days, route_duration, seller_duration } = report.reference.coefficients
  return <p>Three inputs, same cutoffs as the refit. Holding the others fixed, an extra promised day lowers
    estimated odds of delay by {odds(window_days)}. An extra day of typical transit raises the odds by
    {' '}{odds(route_duration)} for a route or {odds(seller_duration)} for a seller.</p>
}

function Calibration({ results, report }: { results: Results, report: AuditReport }) {
  const [model, setModel] = useState<Model>('planner')
  const score = results.models[model]
  const max = Math.max(.25, ...score.bands.flatMap(band => band.orders
    ? [band.forecast / band.orders, band.late / band.orders] : []))
  return <section className="panel calibration" aria-labelledby="forecast-title">
    <div className="panel-header">
      <h2 id="forecast-title"><ChartSpline size={20} />Forecast vs. actual late rate</h2>
      <div className="segments" role="group" aria-label="Forecast model">
        {(Object.keys(models) as Model[]).map(key =>
          <button key={key} aria-pressed={model === key} onClick={() => setModel(key)}>{models[key]}</button>)}
      </div>
    </div>
    <div className="calibration-body">
      <figure aria-label="Late rate by predicted risk">
        <figcaption>
          <span>Risk at approval</span>
          <span><i />Forecast</span>
          <span><i />Actual</span>
        </figcaption>
        {score.bands.map(({ from, orders, forecast, late }, index) => {
          const next = score.bands[index + 1]?.from
          const label = next ? from ? from * 100 + '% to <' + next * 100 + '%' : 'Below ' + next * 100 + '%'
            : from * 100 + '% or more'
          return <div className="risk-band" key={from}>
            <div><strong>{label}</strong><small>{format(late)} late of {format(orders)}</small></div>
            {orders ? <div>
              {[forecast, late].map((count, i) => <div className="audit-bar" key={i}>
                <span><i style={{ width: percent(count / orders / max) }} /></span>
                <b aria-label={`${i ? 'Actual' : 'Forecast'} ${percent(count / orders)}`}>{percent(count / orders)}</b>
              </div>)}
            </div> : <p>No orders</p>}
          </div>
        })}
      </figure>
      <div className="model-notes" aria-live="polite">
        <h3>{rules[model]}</h3>
        <ModelNotes model={model} report={report} />
        <dl>
          <div><dt>Forecast</dt><dd>{percent(score.forecast / results.orders)}</dd></div>
          <div><dt>Actual</dt><dd>{percent(results.late / results.orders)}</dd></div>
          <div><dt>ROC AUC</dt><dd>{score.auc.toFixed(3)}</dd></div>
          <div><dt>Avg. precision</dt><dd>{percent(score.ap)}</dd></div>
          <div><dt>Brier score</dt><dd>{score.brier.toFixed(4)}</dd></div>
        </dl>
        <p>Based on all {format(results.orders)} eligible orders in this period, regardless of capacity.</p>
      </div>
    </div>
  </section>
}

function EarlierMonths({ rows, capacity }: { rows: AuditReport['earlier'], capacity: number }) {
  const i = capacity - 1
  const total = (key: typeof widerRules[number]) => rows.reduce((sum, month) => sum + month[key][i], 0)
  return <details className="panel selection-check earlier-months">
    <summary>Did the same rule win in earlier months?
      <span>January – June 2018</span><ChevronDown size={18} />
    </summary>
    <div>
      <div>
        <p>We retrained the travel time and risk models before each month using only deliveries already recorded.</p>
        <p>At up to {capacity} {capacity === 1 ? 'slot' : 'slots'} per day, travel time flagged
          {' '}<strong>{format(total('transit'))}</strong> late deliveries, logistic regression flagged
          {' '}<strong>{format(total('logistic'))}</strong>, the XGBoost refit flagged
          {' '}<strong>{format(total('refit'))}</strong> and earliest deadline flagged
          {' '}<strong>{format(total('deadline'))}</strong>. The table highlights each month’s highest count.</p>
      </div>
      <table aria-label="Late deliveries flagged in earlier months">
        <thead><tr><th>Month</th><th>Slots</th><th>Travel</th><th>Deadline</th><th>Refit</th><th>Logistic</th></tr></thead>
        <tbody>{rows.map(row => {
          const best = Math.max(...widerRules.map(key => row[key][i]))
          const date = new Date(row.month + '-01T00:00:00Z')
          return <tr key={row.month}>
            <th scope="row">{date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</th>
            <td>{format(row.slots[i])}</td>
            {widerRules.map(key => <td key={key}>
              {row[key][i] === best ? <strong>{row[key][i]}</strong> : row[key][i]}
            </td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
  </details>
}

function Selection({ results, queue }: { results: Results, queue: Queue }) {
  return <details className="panel selection-check">
    <summary>What changes if we include orders without a reliable outcome?
      <span>{format(results.approvals - results.orders)} more orders</span><ChevronDown size={18} />
    </summary>
    <div>
      <div>
        <p>At approval, {format(results.approvals)} single-seller orders had enough information to rank.
          We kept all of them and filled {format(queue.widerSlots)} slots per rule. Orders without a usable
          delivery record take up slots and stay in the unknown column.</p>
        <p>The queues group a whole day’s approvals. {results.sameDay} orders arrived on the same day,
          so a dispatcher working in real time would see a different queue.</p>
      </div>
      <table aria-label="Queues including unknown outcomes">
        <thead><tr><th>Rule</th><th>Known late</th><th>Unknown</th></tr></thead>
        <tbody>{widerRules.map(key => <tr key={key}>
          <th scope="row">{rules[key]}</th>
          <td>{queue[`${key}Known`]}</td><td>{queue[`${key}Unknown`]}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>
}

function AuditView({ report, capacity, setCapacity }: Omit<Props, 'data'> & { report: AuditReport }) {
  const [period, setPeriod] = useState<Period>(currentPeriod)
  useEffect(() => {
    const sync = () => setPeriod(currentPeriod())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const results = report.periods[period]
  const queue = results.queues[capacity - 1]

  return <div className="audit">
    <div className="report-layout">
      <Scorecard queue={queue} results={results} period={period} />
      <section className="panel audit-controls" aria-labelledby="audit-settings">
        <div className="panel-header">
          <h2 id="audit-settings"><SlidersHorizontal size={18} />Replay settings</h2>
          <button className="plain" onClick={() => { location.hash = 'audit'; setCapacity(20) }}>
            <RotateCcw size={14} />Reset
          </button>
        </div>
        <div className="segments" role="group" aria-label="Audit dates">
          {(Object.keys(periods) as Period[]).map(key => <button key={key} aria-pressed={period === key}
            onClick={() => { location.hash = key === 'all' ? 'audit' : 'audit/' + key }}>{periods[key]}</button>)}
        </div>
        <Capacity capacity={capacity} setCapacity={setCapacity} />
        <TieRange queue={queue} />
      </section>
    </div>
    <Calibration results={results} report={report} />
    <Selection results={results} queue={queue} />
    <EarlierMonths rows={report.earlier} capacity={capacity} />
    <div className="audit-links">
      <a href={method} target="_blank" rel="noreferrer">Training dates, metrics and limitations <ArrowUpRight size={15} /></a>
      <button className="secondary" onClick={() => exportAudit(period, results)}>
        <Download size={15} />Export all capacities
      </button>
    </div>
  </div>
}

export default function Audit({ data, capacity, setCapacity }: Props) {
  const check = useMemo(() => compare(data.days, 20), [data.days])
  return <Snapshot<AuditReport> file="benchmark.json" label="model audit">{report => {
    const all = report.periods.all
    const queue = all.queues[19]
    if (all.orders !== data.metrics.orders || all.late !== data.metrics.late || queue.slots !== check.slots
        || queue.transit !== check.transit || queue.planner !== check.risk || queue.deadline !== check.deadline) {
      return <p role="alert">This audit and the planner use different records. Refresh to load the latest version.</p>
    }
    return <AuditView report={report} capacity={capacity} setCapacity={setCapacity} />
  }}</Snapshot>
}
