import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Eye, EyeOff, Info, Route } from 'lucide-react'
import states from './brazil.json'
import { dateLabel, format, money, percent, policies, rank, type Order, type Policy } from './domain'
import { describe, displayValue, explain, probability, type Explanation, type Factor, type ScoredOrder } from './explanation'
import { orderPath } from './orderLink'
import { Dialog } from './Dialog'
import CopyLink from './CopyLink'
import './order.css'

type Props = {
  day: string, item: Order, orders: Order[], capacity: number, policy: Policy, revealed: boolean, close: () => void
}

const method = 'https://github.com/CasperLukeT/DelayDesk/blob/main/pipeline/explanations.md'
const visibleInputs = 6

function OrderSummary({ item, day, capacity, orders, policy, revealed }: Omit<Props, 'close'>) {
  const [visible, setVisible] = useState(revealed)
  const position = (rule: Policy) => rank(orders, rule).findIndex(order => order.id === item.id) + 1
  const ranks = { risk: position('risk'), deadline: position('deadline') }
  const chosen = ranks[policy] <= capacity
  const days = Math.abs(item.delay)
  const arrival = days ? days + (days === 1 ? ' day' : ' days') + (item.delay > 0 ? ' late' : ' early') : 'On time'

  return <section className="network order-summary" aria-label="Order summary">
    <div className="order-route">
      <h3><Route size={19} />{states[item.from].name} → {states[item.to].name}</h3>
      <p>{item.category}{item.km !== null && ' · ' + format(item.km) + ' km'}</p>
    </div>
    <div className="order-score">
      <span>Predicted delay risk</span>
      <strong>{percent(item.risk)}</strong>
    </div>
    <div className="order-position">
      <div>Rank among {format(orders.length)} orders</div>
      <dl>{(['risk', 'deadline'] as const).map(rule =>
        <div key={rule} aria-current={rule === policy} className={rule === policy ? 'active-rule' : ''}>
          <dt>{policies[rule]}</dt><dd>#{ranks[rule]}</dd>
        </div>)}</dl>
      <span className={chosen ? 'taken' : ''}>
        {chosen && <Check size={14} />} {chosen ? 'Selected' : 'Outside queue'} · {Math.min(capacity, orders.length)}
        {Math.min(capacity, orders.length) === 1 ? ' slot' : ' slots'}
      </span>
    </div>
    <dl className="order-facts">
      <div><dt>Approved</dt><dd>{dateLabel(day, 0, true)}</dd></div>
      <div><dt>Promised by</dt><dd>{dateLabel(day, item.days, true)}</dd></div>
      <div><dt>Seller</dt><dd>#{item.seller}</dd></div>
      <div><dt>Order value</dt><dd>{money(item.value, 2)}</dd></div>
    </dl>
    <div className="order-outcome">
      {visible && <p role="status">Delivered {dateLabel(day, item.days + item.delay)} · <b>{arrival}</b></p>}
      <button onClick={() => setVisible(!visible)} aria-pressed={visible}>
        {visible ? <><EyeOff size={16} />Hide outcome</> : <><Eye size={16} />Reveal outcome</>}
      </button>
    </div>
  </section>
}

function impactLabel(value: number, shap: boolean) {
  if (!shap) {
    const odds = Math.exp(value).toFixed(2)
    return odds === '1.00' && value !== 0 ? '≈1×' : odds + '×'
  }
  if (value === 0) return '0.000'
  const magnitude = Math.abs(value)
  return (value > 0 ? '+' : '−') + (magnitude < .0005 ? magnitude.toPrecision(1) : magnitude.toFixed(3))
}

const magnitude = (value: number, shap: boolean) => Math.abs(shap ? value : Math.expm1(value))

function Contribution({ factor, peak, shap, current, select, index }: {
  factor: Factor, peak: number, shap: boolean, current: boolean, select: () => void, index: number
}) {
  const direction = factor.logOdds > 0 ? 'raises' : factor.logOdds < 0 ? 'lowers' : 'neutral'
  return <button className={'factor-row ' + direction} onClick={select}
    aria-pressed={current} aria-controls="factor-note" style={{ order: 2 * index }}>
    <span>{factor.label}<small>{displayValue(factor)}</small></span>
    <span className="factor-plot" aria-hidden="true">
      <i style={{ width: percent(.5 * magnitude(factor.logOdds, shap) / peak) }} />
    </span>
    <b>{impactLabel(factor.logOdds, shap)}</b>
  </button>
}

function Breakdown({ report }: { report: Explanation }) {
  const [shap, setShap] = useState(false)
  const [all, setAll] = useState(false)
  const [index, setIndex] = useState(0)
  const { baseLogOdds, factors } = report
  const current = factors[index]
  const peak = Math.max(...factors.map(factor => magnitude(factor.logOdds, shap))) || 1

  return <section className={'breakdown' + (all ? ' expanded' : '')} aria-labelledby="breakdown-title">
    <div className="breakdown-title">
      <h3 id="breakdown-title">What drove this score?</h3>
      <div className="segments" role="group" aria-label="Contribution units">
        <button aria-pressed={!shap} onClick={() => setShap(false)}>Odds</button>
        <button aria-pressed={shap} onClick={() => setShap(true)}>SHAP</button>
      </div>
    </div>
    <p>{shap
      ? <>Add all {factors.length} TreeSHAP values to the baseline of <b>{baseLogOdds.toFixed(3)}</b> in log-odds.
        Converting the total to a probability gives <b>{percent(report.risk)}</b>.</>
      : <>The model starts at <b>{percent(probability(baseLogOdds))}</b> risk. Each input multiplies the odds
        of delay. Above 1× raises them, below 1× lowers them.</>}</p>
    <div className="factor-head" aria-hidden="true">
      <span>Input at approval</span><span>Lower<i />Higher</span><span>{shap ? 'Log-odds' : 'Odds'}</span>
    </div>
    <div className="factor-rows" role="group" aria-label="Inputs by absolute SHAP value">
      {(all ? factors : factors.slice(0, visibleInputs)).map((factor, i) =>
        <Contribution key={factor.key} factor={factor} current={index === i} index={i} peak={peak} shap={shap}
          select={() => setIndex(i)} />)}
      <div className="factor-note" id="factor-note" role="status" style={{ order: 2 * index + 1 }}>
        <Info size={16} /><p><strong>{current.label}.</strong> {describe(current, report.history)}</p>
      </div>
    </div>
    <div className="breakdown-actions">
      <button aria-expanded={all} onClick={() => { setAll(!all); if (index >= visibleInputs) setIndex(0) }}>
        {all ? 'Show top ' + visibleInputs : 'Show all ' + factors.length + ' inputs'}<ChevronDown size={16} />
      </button>
      {import.meta.env.MODE === 'service' &&
        <a href={'/api/v1/explanations/' + report.id} target="_blank" rel="noreferrer">JSON<ArrowUpRight size={14} /></a>}
      <a href={method} target="_blank" rel="noreferrer">How it works<ArrowUpRight size={14} /></a>
    </div>
    <p className="model-caveat">These values explain the forecast. They can’t establish what caused a delay.</p>
  </section>
}

export function ScoreExplanation({ item, day }: { item: ScoredOrder, day: string }) {
  const [report, setReport] = useState<Explanation>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    explain(day, item)
      .then(result => { if (active) setReport(result) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [day, item, attempt])

  if (failed) return <div className="explanation-status" role="alert">
    Couldn’t load the inputs for this score.
    <button className="secondary" onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Retry</button>
  </div>
  return report ? <Breakdown report={report} />
    : <div className="explanation-status" role="status">Loading the score breakdown…</div>
}

export default function OrderDetails({ close, ...props }: Props) {
  const { item, day, capacity, policy } = props
  return <Dialog title={'Order #' + item.id} close={close} className="order-dialog"
    actions={<CopyLink path={orderPath(item.id, policy, capacity)} label="Order link" />}>
    <div className="order-body">
      <OrderSummary {...props} />
      <ScoreExplanation item={item} day={day} />
    </div>
  </Dialog>
}
