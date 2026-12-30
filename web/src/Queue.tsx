import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Download, Search, X } from 'lucide-react'
import states from './brazil.json'
import { dateLabel, exportQueue, money, percent, policies, type Order, type Policy, type StateCode } from './domain'

type QueueProps = {
  day: string
  ranked: Order[]
  selected: Order[]
  missed?: Order[]
  closeReview: () => void
  revealed: boolean
  policy: Policy
  inspect: (id: string) => void
  destination: StateCode | null
  preview: StateCode | null
  highlight: (order: Order | null) => void
}
const PAGE_SIZE = 8

function Arrival({ delay }: { delay: number }) {
  return <span className={delay > 0 ? 'status late' : 'status on-time'}>
    {delay > 0 ? `${delay} day${delay !== 1 ? 's' : ''} late` : 'On time'}
  </span>
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function matchesQuery(o: Order, term: string) {
  if (!term) return true
  const code = term.toUpperCase()
  if (Object.hasOwn(states, code)) return o.from === code || o.to === code
  if (/^[a-z]{2}\s*(?:→|->|-)\s*[a-z]{2}$/.test(term)) return code.slice(0, 2) === o.from && code.slice(-2) === o.to
  return [o.id, o.seller, o.category, states[o.from].name, states[o.to].name].some(field => fold(field).includes(term))
}

export default function Queue({
  ranked, selected, day, revealed, policy, inspect, destination, preview, highlight, missed, closeReview,
}: QueueProps) {
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [page, setPage] = useState(0)
  const table = useRef<HTMLTableElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const filter = fold(query.trim().replace(/^#/, ''))
  const rows = missed ?? (showAll ? ranked : selected)
  const matches = rows.filter(o => (!destination || o.to === destination) && matchesQuery(o, filter))
  const pages = Math.ceil(matches.length / PAGE_SIZE)
  const current = Math.min(page, Math.max(pages - 1, 0))
  const start = current * PAGE_SIZE
  const positions = new Map(ranked.map((o, i) => [o.id, i + 1]))

  useEffect(() => { setPage(0) }, [destination, policy])
  useEffect(() => { highlight(null) }, [highlight, page, query, showAll, destination])

  function navigate(event: KeyboardEvent, index: number) {
    const moves: Record<string, number> = {
      ArrowUp: index - 1, ArrowDown: index + 1, PageUp: index - PAGE_SIZE, PageDown: index + PAGE_SIZE,
      Home: 0, End: matches.length - 1,
    }
    if (!Object.hasOwn(moves, event.key)) return
    event.preventDefault()
    const next = Math.min(matches.length - 1, Math.max(0, moves[event.key]))
    setPage(Math.floor(next / PAGE_SIZE))
    requestAnimationFrame(() => table.current?.querySelectorAll('button')[next % PAGE_SIZE]?.focus())
  }

  function clearSearch() {
    setQuery('')
    setPage(0)
    search.current?.focus()
  }

  return <section id="dispatch-queue" tabIndex={-1} className="panel queue dispatch-queue"
    aria-label={missed ? 'Missed delays' : 'Dispatch queue'}>
    <div className="panel-header">
      <div>
        <h2>{missed ? 'Missed delays' : showAll ? 'All orders' : 'Priority queue'} <span className="count" aria-live="polite">{matches.length}</span></h2>
        {!missed && <p className="review-context">Open an order to see why it ranked here.</p>}
        {missed && <p className="review-context">{dateLabel(day)} · {policies[policy]} · Outside the top {selected.length}
          {destination && ' · To ' + destination}</p>}
      </div>
      <div className="queue-tools">
        {missed ? <button className="back-to-queue" onClick={closeReview}><ArrowLeft size={15} />Back to queue</button>
          : <label className="check"><input type="checkbox" checked={!showAll}
            onChange={event => { setShowAll(!event.target.checked); setPage(0) }} />
            <span><Check size={12} /></span>Selected only</label>}
        <div className="search"><Search size={16} />
          <input ref={search} type="search" placeholder="Search…" aria-label="Search orders, sellers, states or categories"
            value={query} onChange={event => { setQuery(event.target.value); setPage(0) }} />
          {query && <button aria-label="Clear search" onClick={clearSearch}><X size={14} /></button>}
        </div>
        <button className="secondary export" aria-label="Export filtered queue to CSV" disabled={!matches.length}
          title="Download matching orders" onClick={() => exportQueue(matches, day, revealed, positions, policy, selected.length)}>
          <Download size={16} /><span>Export</span>
        </button>
      </div>
    </div>
    <div className="table-wrap">
      <table ref={table} aria-label="Orders by dispatch priority" aria-describedby="queue-keys">
        <thead><tr>
          <th className="position" title="Priority across all orders on this day">Rank</th>
          <th>Order</th><th className="category">Category</th><th>Route</th>
          <th className="amount">Order value</th>
          <th className={'deadline ' + (policy === 'deadline' ? 'sorted' : '')}
            aria-sort={policy === 'deadline' ? 'ascending' : undefined}>Promised by{policy === 'deadline' && ' ↑'}</th>
          <th className={policy !== 'deadline' ? 'sorted' : ''}
            aria-sort={policy !== 'deadline' ? 'descending' : undefined}>
            {policy === 'transit' ? 'Trip / time left' : 'Delay risk'}{policy !== 'deadline' && ' ↓'}</th>
          {revealed && <th>Outcome</th>}<th className="chevron"><span className="visually-hidden">Details</span></th>
        </tr></thead>
        <tbody className={revealed ? 'revealed' : undefined} onPointerLeave={event => {
          const row = event.currentTarget.querySelector<HTMLTableRowElement>('tr:focus-within')
          highlight(row ? matches[start + row.sectionRowIndex] : null)
        }}>
          {matches.slice(start, start + PAGE_SIZE).map((item, index) => {
            const position = positions.get(item.id)!
            return <tr key={item.id} onClick={() => inspect(item.id)} className={preview === item.to ? 'inbound' : undefined}
              onPointerMove={event => { if (event.pointerType !== 'touch') highlight(item) }}>
              <td className="position">{position}</td>
              <td className="order-cell"><button className="order-link" title="Open the order and see how it ranked"
                aria-label={'Order details ' + item.id}
                onFocus={() => highlight(item)} onBlur={() => highlight(null)}
                onKeyDown={event => navigate(event, index + start)}>
                {showAll && position <= selected.length && <Check size={14} aria-label="Selected" />}#{item.id}
              </button></td>
              <td className="category" title={item.category}>{item.category}</td>
              <td className="lane-cell"><span className="route" title={states[item.from].name + ' to ' + states[item.to].name}>
                {item.from}<ArrowRight size={14} />{item.to}
              </span></td>
              <td className="amount">{money(item.value, 2)}</td>
              <td className="deadline"><span>Due </span>{dateLabel(day, item.days)}</td>
              <td className={policy === 'transit' ? 'risk-cell travel-cell' : 'risk-cell'}><div className="risk">
                <span className="risk-track"><span style={{ width: percent(policy === 'transit' ? Math.min(1, item.transit / 2) : item.risk) }} /></span>
                {policy === 'transit' ? item.transit.toFixed(2) + '×' : percent(item.risk)}
              </div></td>
              {revealed && <td className="arrival"><Arrival delay={item.delay} /></td>}
              <td className="chevron"><ChevronRight size={17} /></td>
            </tr>
          })}
        </tbody>
      </table>
    </div>
    {!matches.length ? <div className="empty">
      {filter ? <>No matching orders. <button onClick={clearSearch}>Clear search</button></>
        : <>No selected orders for this destination. <button onClick={() => { setShowAll(true); setPage(0) }}>
          Show all orders{destination && ' to ' + destination}
        </button></>}
    </div> : <div className="pagination">
      <span>{start + 1}–{Math.min(start + PAGE_SIZE, matches.length)} of {matches.length} orders</span>
      <div><button disabled={current === 0} aria-label="Previous page" onClick={() => setPage(current - 1)}>
        <ChevronLeft size={17} /></button>
        {current + 1} / {pages}
        <button disabled={current + 1 >= pages} aria-label="Next page" onClick={() => setPage(current + 1)}>
          <ChevronRight size={17} /></button>
      </div>
    </div>}
    <span id="queue-keys" className="visually-hidden">Ranks cover the whole day. Use up and down arrows to browse orders,
      Page Up and Page Down to move between pages, or Enter to see the score breakdown.</span>
  </section>
}
