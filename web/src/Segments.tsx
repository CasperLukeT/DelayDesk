import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download,
  MapPin, Package, Route, Search, Store,
} from 'lucide-react'
import { format, percent, type Replay } from './domain'
import {
  dimensions, exportLateOrders, groupName, investigate, rate,
  type Counts, type Dimension, type Segment, type SegmentReport,
} from './segmentData'
import './segments.css'

const icons = { destination: MapPin, category: Package, seller: Store }
const columns = { orders: 'Orders', late: 'Late', rate: 'Late rate', forecast: 'Forecast' }
type SortKey = keyof typeof columns
const score = (row: Segment, sort: SortKey) => sort === 'rate' ? rate(row) : row[sort]
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const pageSize = 6

function MonthlyRate({ label, counts, minimum, peak }: {
  label: string, counts: Counts, minimum: number, peak: number
}) {
  const available = counts.orders >= minimum
  return <div className="month-rate">
    <span>{label}</span>
    <div><i style={{ width: available ? percent(rate(counts) / peak) : '0%' }} /></div>
    <strong>{available ? percent(rate(counts)) : '—'}</strong>
    <small>{format(counts.late)} late out of {format(counts.orders)} orders</small>
  </div>
}

function Profile({ row, dimension, data, minimum }: {
  row: Segment, dimension: Dimension, data: Replay, minimum: number
}) {
  const Icon = icons[dimension]
  const { july, august } = row
  const peak = Math.max(.1, ...[july, august].filter(month => month.orders >= minimum).map(rate))
  const change = (rate(august) - rate(july)) * 100
  return <section id="profile" className="network segment-profile" aria-label="Segment details" aria-live="polite">
    <div>
      <h2><Icon size={19} />{groupName(dimension, row.key)}</h2>
      <div className="profile-count">{format(row.late)} <span>{row.late === 1 ? 'late delivery' : 'late deliveries'}</span></div>
      <p>{percent(row.late / data.metrics.late)} of all delays · {percent(row.orders / data.metrics.orders)} of orders</p>
    </div>
    <div className="month-chart">
      <div className="panel-header">
        Late rate by approval month
        {july.orders >= minimum && august.orders >= minimum &&
          <span title="Change in percentage points">{change > 0 ? '+' : ''}{change.toFixed(1)} pp</span>}
      </div>
      <MonthlyRate label="1–31 Jul" counts={july} minimum={minimum} peak={peak} />
      <MonthlyRate label="1–26 Aug" counts={august} minimum={minimum} peak={peak} />
      {(july.orders < minimum || august.orders < minimum) && <small>Rates need {minimum}+ orders in that month.</small>}
    </div>
    <dl>
      <div><dt>Forecast delays</dt><dd>{row.forecast.toFixed(1)}</dd></div>
      <div><dt>Total days late</dt><dd>{format(row.daysLate)}</dd></div>
      <div><dt title="Among late orders only">Avg. delay</dt><dd>{row.late ? (row.daysLate / row.late).toFixed(1) + ' d' : '—'}</dd></div>
    </dl>
  </section>
}

function FollowUp({ data, dimension, row, minimum }: {
  data: Replay, dimension: Dimension, row: Segment, minimum: number
}) {
  const { orders, late, focus } = useMemo(() =>
    investigate(data.days, dimension, row.key, minimum), [data.days, dimension, row.key, minimum])
  if (orders !== row.orders || late.length !== row.late) {
    return <p role="alert">Order details are out of sync with this report. Refresh to load the latest data.</p>
  }
  const direction = dimension === 'destination' ? focus?.[0] === row.key ? 'within' : 'from' : 'to'
  const check = {
    destination: 'Compare promised delivery windows with actual transit times on this route.',
    category: 'Check whether heavier products had enough time in transit.',
    seller: 'Check the time between approval and carrier pickup for this seller.',
  }
  return <section className="panel follow-up" aria-label="Investigation">
    <div>
      <h2><Route size={19} />{focus
        ? `Check orders ${direction} ${groupName('destination', focus[0])}`
        : 'No route to prioritise'}</h2>
      <p>{focus ? <>
        Of {format(focus[1].orders)} orders {direction} this state, {format(focus[1].late)} arrived late.
        That accounts for {percent(focus[1].late / row.late)} of delays in this group. {check[dimension]}
      </> : <>No state had both a late delivery and at least {minimum} orders in this group.</>}</p>
    </div>
    <button className="secondary" disabled={!late.length} onClick={() => exportLateOrders(late, dimension, row.key)}>
      <Download size={15} />Export {format(row.late)} late {row.late === 1 ? 'order' : 'orders'}
    </button>
  </section>
}

function currentDimension(): Dimension {
  const key = location.hash.split('/')[1]
  return key === 'seller' || key === 'category' ? key : 'destination'
}

function Breakdown({ report, data }: { report: SegmentReport, data: Replay }) {
  const [dimension, setDimension] = useState<Dimension>(currentDimension)
  const [minimum, setMinimum] = useState(report.minimum)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('late')
  const [descending, setDescending] = useState(true)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState('')
  const detail = useRef<HTMLDivElement>(null)
  const group = report.groups[dimension]
  const qualified = group.rows.filter(row => row.orders >= minimum)
  const volume = qualified.reduce((sum, row) => sum + row.orders, 0)
  const peak = Math.max(.1, ...qualified.map(rate))
  const matches = qualified.filter(row =>
    normalize(row.key + ' ' + groupName(dimension, row.key)).includes(normalize(query.trim())))
  matches.sort((a, b) => (score(a, sort) - score(b, sort)) * (descending ? -1 : 1) || b.orders - a.orders)
  const start = page * pageSize
  const visible = matches.slice(start, start + pageSize)
  const current = visible.find(row => row.key === selected) ?? visible[0]

  function showPage(index: number) {
    setPage(index)
    setSelected('')
  }

  useEffect(() => {
    function sync() {
      setDimension(currentDimension())
      setQuery('')
      showPage(0)
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  return <>
    <div className="report-layout segment-layout">
      <section className="panel group-browser" aria-label="Delivery groups">
        <div className="group-filters">
          <div className="segments" role="group" aria-label="Group by">
            {(Object.keys(dimensions) as Dimension[]).map(key => {
              const Icon = icons[key]
              return <button key={key} aria-pressed={dimension === key}
                onClick={() => { location.hash = key === 'destination' ? 'segments' : 'segments/' + key }}>
                <Icon size={16} />{dimensions[key]}
              </button>
            })}
          </div>
          <select className="secondary" aria-label="Minimum orders" value={minimum}
            onChange={event => { setMinimum(Number(event.target.value)); showPage(0) }}>
            {[report.minimum, 50, 100].map(n => <option value={n} key={n}>{n}+ orders</option>)}
          </select>
        </div>
        <div className="group-tools">
          <p>{qualified.length} of {format(group.count)} groups · {percent(volume / data.metrics.orders)} of orders</p>
          <label className="search"><Search size={15} />
            <input type="search" aria-label="Find a group" placeholder="Find a group" value={query}
              onChange={event => { setQuery(event.target.value); showPage(0) }} />
          </label>
        </div>
        <table aria-label="Delivery performance by group">
          <thead><tr>
            <th>{dimensions[dimension]}</th>
            {(Object.keys(columns) as SortKey[]).map(key => {
              const Icon = key !== sort ? ArrowUpDown : descending ? ArrowDown : ArrowUp
              return <th key={key} className={sort === key ? 'sorted' : ''}
                aria-sort={sort === key ? descending ? 'descending' : 'ascending' : undefined}>
                <button onClick={() => {
                  setDescending(key !== sort || !descending)
                  setSort(key)
                  showPage(0)
                }}>{columns[key]}<Icon size={13} /></button>
              </th>
            })}
          </tr></thead>
          <tbody>{visible.map(row => {
            const active = row === current
            return <tr key={row.key} className={active ? 'chosen' : ''} onClick={() => {
              setSelected(row.key)
              if (window.matchMedia('(max-width: 940px)').matches) detail.current?.scrollIntoView({ block: 'nearest' })
            }}>
              <td><button aria-controls="profile" aria-pressed={active}>
                {dimension === 'destination' && <span aria-hidden="true">{row.key}</span>}
                {groupName(dimension, row.key)}
              </button></td>
              <td>{format(row.orders)}</td>
              <td>{format(row.late)}</td>
              <td><div className="rate-value"><span><i style={{ width: percent(rate(row) / peak) }} /></span>
                {percent(rate(row))}</div></td>
              <td>{row.forecast.toFixed(1)}</td>
            </tr>
          })}</tbody>
        </table>
        {current ? <div className="pagination">
          <span>{start + 1}–{start + visible.length} of {matches.length} groups</span>
          <div>
            <button disabled={!page} aria-label="Previous groups" onClick={() => showPage(page - 1)}><ChevronLeft size={17} /></button>
            {page + 1} / {Math.ceil(matches.length / pageSize)}
            <button disabled={start + pageSize >= matches.length} aria-label="Next groups"
              onClick={() => showPage(page + 1)}><ChevronRight size={17} /></button>
          </div>
        </div> : <div className="empty">No groups match this search.
          <button onClick={() => { setQuery(''); showPage(0) }}>Clear search</button>
        </div>}
      </section>
      <div ref={detail} className="profile-container">
        {current ? <Profile row={current} dimension={dimension} data={data} minimum={report.minimum} />
          : <p className="panel empty">Choose a matching group to see its deliveries.</p>}
      </div>
    </div>
    {current && <FollowUp data={data} dimension={dimension} row={current} minimum={report.minimum} />}
    <p className="segment-note">All eligible orders are included before the volume filter. Forecast counts sum
      the predicted risks. The follow-up highlights the state with the most late orders among those with
      at least {report.minimum} orders in the group. These patterns don’t establish a cause.</p>
  </>
}

export default function Segments({ data }: { data: Replay }) {
  const [report, setReport] = useState<SegmentReport>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch(import.meta.env.BASE_URL + 'segments.json', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Segment report unavailable')
        return response.json()
      })
      .then(setReport)
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt])
  if (failed) return <div className="loading" role="alert">Couldn’t load the segment report.
    <button onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Retry</button>
  </div>
  return report ? <Breakdown report={report} data={data} /> : <div className="loading">Loading delivery groups…</div>
}
