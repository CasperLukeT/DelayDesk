import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  Activity, ArrowUpRight, BellRing, ChevronDown, ChevronLeft, ChevronRight, Download,
  MapPin, PackageSearch, Pause, Play, RotateCcw,
} from 'lucide-react'
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { DayPicker } from './Controls'
import CopyLink from './CopyLink'
import Snapshot from './Snapshot'
import { dateLabel, format, money, percent, type Replay, type StateCode } from './domain'
import { orderPath } from './orderLink'
import {
  destinations, exportFollowUp, exportHistory, followUp, monitorPath, readView,
  type Check, type FollowUp, type MonitorReport, type View,
} from './monitorData'
import states from './brazil.json'
import './monitor.css'

const method = 'https://github.com/CasperLukeT/DelayDesk/blob/main/warehouse/monitor.md'
const rate = (n: number, due: number) => due ? percent(n / due) : '—'
const pageSize = 5

function HistoryChart({ report, dates, view, select }: {
  report: MonitorReport, dates: string[], view: View, select: (state: StateCode) => void
}) {
  const { date, state } = view
  const current = report[date][state]
  const history = dates.filter(day => day <= date)
  const prior = history.length >= 8 ? report[history[history.length - 8]][state] : null
  const compareWeek = prior && prior.due >= 100 && current.due >= 100
  let streak = 0
  for (let i = history.length - 1; i >= 0 && report[history[i]][state].review; i--) streak++
  const points = history.slice(-21).map(day => {
    const row = report[day][state]
    return {
      day: dateLabel(day), actual: row.due ? 100 * row.missed / row.due : null,
      forecast: row.due ? 100 * row.forecast / row.due : null,
    }
  })
  const last = points.at(-1)!
  return <section className="network monitor-trend" aria-label="Missed deadlines over time">
    <div className="monitor-region">
      <label>
        <MapPin size={19} /><span>{states[state].name}</span><ChevronDown size={16} />
        <select aria-label="Destination state" value={state} onChange={event => select(event.target.value as StateCode)}>
          {destinations.map(code => <option value={code} key={code}>
            {states[code].name} ({code}){report[date][code].review ? ' · Review' : ''}
          </option>)}
        </select>
      </label>
      <span className={current.review ? 'review' : ''}>
        {current.review ? <><BellRing size={14} />Review · Day {streak}</>
          : current.due < 100 ? 'Low volume' : 'No alert'}
      </span>
    </div>
    <p>{format(current.due)} {current.due === 1 ? 'order' : 'orders'} due from {dateLabel(date, -7)} to {dateLabel(date, -1)}</p>
    <div className="monitor-rates">
      {(['missed', 'forecast'] as const).map(field => <div key={field}>
        <strong>{rate(current[field], current.due)}</strong>
        <span>{field === 'missed' ? 'Missed deadline' : 'Forecast'}</span>
        {compareWeek && <small>{rate(prior[field], prior.due)} last week</small>}
      </div>)}
    </div>
    {points.some(p => p.actual !== null) ? <div className="monitor-plot">
      <ResponsiveContainer width="100%" height={165}>
        <ComposedChart data={points} margin={{ left: 0, right: 16, top: 10, bottom: 0 }}>
          <defs>
            <linearGradient id="missed-fill" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#69f0d1" stopOpacity=".32" /><stop offset="1" stopColor="#69f0d1" stopOpacity="0" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#ffffff1f" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={22} tickMargin={10} stroke="#c5c6e7" />
          <YAxis width={37} tickLine={false} axisLine={false} stroke="#c5c6e7" tickFormatter={n => n + '%'} />
          <Tooltip contentStyle={{ background: '#171934', border: '1px solid #525785', borderRadius: 9 }}
            formatter={n => Number(n).toFixed(1) + '%'} cursor={{ stroke: '#9799c4' }}
            labelFormatter={label => 'Morning of ' + label} />
          <Area dataKey="actual" name="Missed" stroke="#77f3d9" strokeWidth={2.6} fill="url(#missed-fill)"
            dot={false} isAnimationActive={false} />
          <Line dataKey="forecast" name="Forecast" stroke="#bbadff" strokeWidth={2.3} strokeDasharray="5 4"
            dot={false} isAnimationActive={false} />
          {last.forecast !== null && <ReferenceDot x={last.day} y={last.forecast} fill="#bbadff" stroke="#202148" strokeWidth={2} r={5} />}
          {last.actual !== null && <ReferenceDot x={last.day} y={last.actual} fill="#77f3d9" stroke="#202148" strokeWidth={2} r={5} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div> : <div className="no-monitor-data">No deadlines in this part of the replay.</div>}
    <small>Each point covers the previous seven days.</small>
  </section>
}

function ForecastGap({ state, local, country }: { state: StateCode, local: Check, country: Check }) {
  const rows = [
    { label: states[state].name, check: local },
    { label: 'Other states', check: {
      due: country.due - local.due, missed: country.missed - local.missed,
      forecast: country.forecast - local.forecast,
    } },
    { label: 'Brazil', check: country },
  ]
  const max = Math.max(1, ...rows.map(({ check }) => Math.abs(check.missed - check.forecast)))
  return <section className="panel forecast-gap" aria-label="Forecast gap">
    <h2><Activity size={19} />Where the forecast missed</h2>
    <p>Missed deadlines minus expected delays</p>
    <table aria-label="Missed and expected deliveries by destination">
      <thead><tr><th>Area</th><th>Due</th><th>Missed</th><th>Forecast</th><th>Gap</th></tr></thead>
      <tbody>{rows.map(({ label, check }) => {
        const gap = check.missed - check.forecast
        const rounded = Math.abs(gap).toFixed(1)
        const sign = rounded === '0.0' ? '' : gap > 0 ? '+' : '−'
        return <tr key={label}>
          <th scope="row">{label}</th>
          <td>{format(check.due)}</td>
          <td>{check.missed}</td>
          <td>{check.forecast.toFixed(1)}</td>
          <td className={gap > 0 ? 'above' : 'below'}>
            <div className="gap-cell">
              <div aria-hidden="true"><i style={{ width: Math.abs(gap) / max * 50 + '%' }} /></div>
              <strong>{check.due ? sign + rounded : '—'}</strong>
            </div>
          </td>
        </tr>
      })}</tbody>
    </table>
    <div className="gap-note" data-review={local.review}>
      <strong>{local.due < 100 ? 'Too few deadlines for an alert.'
        : local.review && !country.review ? 'A national check alone would miss this alert.'
          : local.review ? 'Both the state and Brazil need a closer look.'
            : 'This state is below the alert threshold.'}</strong>
      <p>We check states with at least 100 orders due. An alert requires at least 10 more misses
        than expected and a count at least 50% above forecast.</p>
    </div>
  </section>
}

function OpenOrders({ view, check, orders, change }: {
  view: View, check: Check, orders: FollowUp[], change: (patch: Partial<View>) => void
}) {
  const [page, setPage] = useState(0)
  const counts = new Map<StateCode, number>()
  for (const order of orders) counts.set(order.from, (counts.get(order.from) ?? 0) + 1)
  const lanes = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const rows = view.origin ? orders.filter(o => o.from === view.origin) : orders
  const current = Math.min(page, Math.max(Math.ceil(rows.length / pageSize) - 1, 0))
  const start = current * pageSize
  const overdue = view.list === 'overdue'

  function filter(patch: Partial<View>) {
    setPage(0)
    change({ origin: undefined, ...patch })
  }

  return <section className="panel follow-up" aria-label="Open orders">
    <div className="panel-header">
      <h2><PackageSearch size={20} />Open orders</h2>
      <div className="segments" role="group" aria-label="Orders to check">
        <button aria-pressed={overdue} onClick={() => filter({ list: 'overdue' })}>Overdue · {check.open}</button>
        <button aria-pressed={!overdue} onClick={() => filter({ list: 'today' })}>Due today · {check.today}</button>
      </div>
      <label className="secondary monitor-lane">
        {view.origin ? view.origin + ' → ' + view.state : 'All routes'}<ChevronDown size={14} />
        <select aria-label="Filter open orders by route" value={view.origin ?? ''} disabled={!orders.length && !view.origin}
          onChange={event => filter({ origin: event.target.value as StateCode || undefined })}>
          <option value="">All routes ({orders.length})</option>
          {view.origin && !counts.has(view.origin) && <option value={view.origin}>{view.origin} → {view.state} (0)</option>}
          {lanes.map(([from, n]) => <option value={from} key={from}>{from} → {view.state} ({n})</option>)}
        </select>
      </label>
      <button className="secondary" disabled={!rows.length} onClick={() => exportFollowUp(view, rows)}
        aria-label="Export CSV" title="Export the open orders shown here">
        <Download size={15} /><span>Export CSV</span>
      </button>
    </div>
    <p>{overdue
      ? <>Deadlines from {dateLabel(view.date, -7)} to {dateLabel(view.date, -1)} · {check.missed} missed,
        {' '}{check.missed - check.open} delivered late and {check.open} still open.</>
      : <>These orders had no delivery record at the start of {dateLabel(view.date)}.</>}
      {view.origin ? <> Showing <strong>{view.origin} → {view.state}</strong> only.</>
        : lanes.length > 0 && <> Check <strong>{lanes[0][0]} → {view.state}</strong> first
          {' '}({lanes[0][1]} {lanes[0][1] === 1 ? 'order' : 'orders'}).</>}</p>
    {rows.length ? <>
      <table aria-label="Orders without a recorded delivery">
        <thead><tr>
          <th>Order</th><th>Route</th><th>Approved</th><th>Promised</th>
          <th>At check</th><th>Order value</th><th>Risk at approval</th>
        </tr></thead>
        <tbody>{rows.slice(start, start + pageSize).map(order => <tr key={order.id}>
          <td><a href={orderPath(order.id, 'risk', 20)} target="_blank" rel="noreferrer"
            aria-label={'Open original score for ' + order.id} title="Open the approval score in a new tab">
            #{order.id}<ArrowUpRight size={14} /></a></td>
          <td>{order.from} → {view.state}</td>
          <td>{dateLabel(order.approved)}</td><td>{dateLabel(order.promised)}</td>
          <td><span className={overdue ? 'status late' : 'status due-now'}>
            {overdue ? order.daysOverdue + (order.daysOverdue === 1 ? ' day' : ' days') + ' overdue' : 'Due today'}
          </span></td>
          <td>{money(order.value, 2)}</td><td>{percent(order.risk)}</td>
        </tr>)}</tbody>
      </table>
      <div className="pagination">
        <span>{start + 1}–{Math.min(start + pageSize, rows.length)} of {rows.length} open</span>
        <div><button aria-label="Previous orders" disabled={current === 0} onClick={() => setPage(current - 1)}>
          <ChevronLeft size={17} /></button>
          {current + 1} / {Math.ceil(rows.length / pageSize)}
          <button aria-label="Next orders" disabled={start + pageSize >= rows.length} onClick={() => setPage(current + 1)}>
            <ChevronRight size={17} /></button>
        </div>
      </div>
    </> : <div className="empty">{view.origin ? 'No open orders on this route.'
      : overdue ? 'No open orders from that week.' : 'No open orders due today.'}</div>}
  </section>
}

function Morning({ days, report }: { days: Replay['days'], report: MonitorReport }) {
  const dates = useMemo(() => Object.keys(report).sort(), [report])
  const [path, setPath] = useState(location.hash)
  const [playing, setPlaying] = useState(false)
  const view = readView(path, report)
  const date = view?.date ?? dates[0]
  const state = view?.state ?? 'SP'
  const index = dates.indexOf(date)
  const last = index === dates.length - 1
  const orders = useMemo(() => followUp(days, date, state), [days, date, state])

  function navigate(next: View) {
    const url = monitorPath(next)
    history.replaceState(null, '', url)
    setPath(url)
  }

  useEffect(() => {
    const sync = () => { setPlaying(false); setPath(location.hash) }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  useEffect(() => {
    if (!playing || !view || last) return
    const timer = window.setTimeout(() => {
      if (location.hash.split('/')[0] !== '#monitor') return
      navigate({ ...view, date: dates[index + 1], origin: undefined })
      if (index + 2 === dates.length) setPlaying(false)
    }, 1700)
    return () => clearTimeout(timer)
  }, [playing, path, dates, index, last])

  if (!view) return <p role="alert">That morning or state is outside the replay. <a href="#monitor">Open the example</a></p>
  const check = report[date][state]
  if (check.due !== orders.due || check.missed !== orders.missed || Math.abs(check.forecast - orders.forecast) > .00001
    || check.open !== orders.overdue.length || check.today !== orders.today.length) {
    return <p role="alert">The morning report and the planner use different records. Refresh to load the latest version.</p>
  }
  const change = (patch: Partial<View>) => {
    setPlaying(false)
    navigate({ ...view, origin: undefined, ...patch })
  }
  const link = monitorPath(view)
  return <div className="monitor" onFocusCapture={event => {
    if (!event.target.closest('.morning-controls .primary')) setPlaying(false)
  }}>
    <div className="morning-controls">
      <DayPicker day={date} dates={dates} label="Check date" select={date => change({ date })} />
      <button className="primary" onClick={() => {
        if (last) navigate({ ...view, date: dates[0], origin: undefined })
        setPlaying(!playing)
      }}>
        {playing ? <><Pause size={15} />Pause</> : last ? <><RotateCcw size={15} />Replay</> : <><Play size={15} />Play</>}
      </button>
      <label className="capacity morning-range">
        <span>{dateLabel(dates[0])}</span>
        <input type="range" min={0} max={dates.length - 1} value={index} aria-label="Morning timeline"
          aria-valuetext={dateLabel(date, 0, true)} onChange={event => change({ date: dates[Number(event.target.value)] })}
          style={{ '--fill': index / (dates.length - 1) * 100 + '%' } as CSSProperties} />
        <span>{dateLabel(dates.at(-1)!)}</span>
      </label>
      <CopyLink key={link} path={link} label="Morning link" />
    </div>
    <div className="morning-panels">
      <HistoryChart report={report} dates={dates} view={view} select={state => change({ state })} />
      <ForecastGap state={state} local={check} country={report[date].BR} />
    </div>
    <OpenOrders key={date + state} view={view} check={check} orders={orders[view.list]} change={change} />
    <details className="panel monitor-method" onToggle={event => { if (event.currentTarget.open) setPlaying(false) }}>
      <summary>What could the team know that morning?</summary>
      <p>We look back at orders due in the previous seven days. The forecast adds up their original delay
        probabilities. An order missed its deadline if there was no delivery by the end of the promised day.
        A later arrival clears it from the open list but still counts as a miss.</p>
      <p>The check assumes delivery records were available overnight. The replay contains only completed,
        single-seller orders selected in hindsight. Missed scans or cancellations could change a live alert.
        The thresholds are examples. Consecutive mornings share most of their orders.</p>
      <div>
        <a href={method} target="_blank" rel="noreferrer">Timing and SQL <ArrowUpRight size={14} /></a>
        <button className="secondary" onClick={() => exportHistory(report, view)}>
          <Download size={15} />Export morning checks
        </button>
      </div>
    </details>
  </div>
}

export default function Monitor({ days }: { days: Replay['days'] }) {
  return <Snapshot<MonitorReport> file="monitor.json" label="forecast monitor">
    {report => <Morning days={days} report={report} />}
  </Snapshot>
}
