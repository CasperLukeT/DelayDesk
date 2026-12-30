import { useEffect, useState } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import states from './brazil.json'
import { reportPath } from './MorningLimit'
import { dateLabel, downloadCsv, type StateCode } from './domain'

const rules = { model: 'DelayDesk', deadline: 'Earliest deadline', pickup: 'Deadline + pickup' }
type Rule = keyof typeof rules
type Row = { id: string, to: StateCode, dueIn: number, waiting: boolean, delay: number }
type Mornings = Record<string, Record<Rule, Row[]>>

function DailyList({ days, limit, initialDay }: { days: Mornings, limit: number, initialDay: string }) {
  const [day, select] = useState(initialDay)
  const [rule, choose] = useState<Rule>('model')
  const rows = days[day][rule]
  const count = rows.filter(row => row.delay > 0).length
  function save() {
    downloadCsv('checks-' + rule + '-' + limit + '-' + day + '.csv', [
      ['check_date', 'method', 'order', 'destination', 'pickup_recorded', 'due_in_days', 'days_late'],
      ...rows.map(row => [day, rule, row.id, row.to, Number(!row.waiting), row.dueIn, Math.max(0, row.delay)]),
    ])
  }
  return <section className="daily-list" aria-label="Daily checks">
    <a className="daily-back" href={reportPath(limit)}>← Full report &amp; analysis</a>
    <div className="check-options">
      <select aria-label="Morning" value={day} onChange={event => select(event.target.value)}>
        {Object.keys(days).map(key => <option key={key} value={key}>{dateLabel(key, 0, true)}</option>)}
      </select>
      <select aria-label="Check method" value={rule} onChange={event => choose(event.target.value as Rule)}>
        {Object.entries(rules).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <button onClick={save}><Download size={15} /> CSV</button>
    </div>
    <p role="status">{count} of the {rows.length} flagged orders arrived late.</p>
    <div tabIndex={0} role="region" aria-label="Orders checked" className="check-scroll">
      <table>
        <thead><tr><th>Order</th><th>At 9 am</th><th>Due</th><th>Outcome</th></tr></thead>
        <tbody>
          {rows.map(row => <tr key={row.id}>
            <td>#{row.id}<small>{states[row.to].name}</small></td>
            <td>{row.waiting ? 'No pickup scan' : 'With courier'}</td>
            <td>{dateLabel(day, row.dueIn)}</td>
            <td>{row.delay > 0 ? <strong>{row.delay} {row.delay === 1 ? 'day' : 'days'} late</strong> : 'On time'}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>
}

export default function CheckList({ limit, initialDay }: { limit: number, initialDay: string }) {
  const [open, toggle] = useState(location.hash === '#checks')
  const [days, update] = useState<Mornings>()
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!open || days) return
    const controller = new AbortController()
    fail(false)
    const source = import.meta.env.MODE === 'service' ? '/api/v1/mornings/' + limit : './mornings/' + limit + '.json'
    fetch(source, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Review unavailable')
      return response.json()
    }).then(update).catch(() => { if (!controller.signal.aborted) fail(true) })
    return () => controller.abort()
  }, [open, days, limit, attempt])
  return <details className="check-list" id="checks" open={open} onToggle={event => toggle(event.currentTarget.open)}>
    <summary>See the daily lists <ChevronDown size={18} /></summary>
    {days ? <DailyList days={days} limit={limit} initialDay={initialDay} />
      : error ? <button onClick={() => retry(attempt + 1)}>Couldn’t load the lists. Try again</button>
        : open && <p role="status">Loading orders…</p>}
  </details>
}
