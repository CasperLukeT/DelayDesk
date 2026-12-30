import { useState } from 'react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Download, Search, X } from 'lucide-react'
import states from './brazil.json'
import { dateLabel, exportQueue, format, money, percent, type Order, type Policy } from './domain'
import { Dialog } from './Dialog'

type QueueProps = {
  day: string
  ranked: Order[]
  selected: Order[]
  revealed: boolean
  policy: Policy
}
const PAGE_SIZE = 8

function Arrival({ delay }: { delay: number }) {
  return <span className={delay > 0 ? 'status late' : 'status on-time'}>
    {delay > 0 ? `${delay} day${delay !== 1 ? 's' : ''} late` : 'On time'}
  </span>
}

function OrderDetails({ item, day, chosen, policy, revealed, close }: {
  item: Order, day: string, chosen: boolean, policy: Policy, revealed: boolean, close: () => void
}) {
  return <Dialog title={'Order #' + item.id} close={close}>
    <h3>{states[item.from].name} → {states[item.to].name}</h3>
    <p>{item.category} · {item.km !== null ? format(item.km) + ' km between postal areas' : 'Distance unavailable'}</p>
    <dl className="details">
      <dt>Seller</dt><dd>#{item.seller}</dd>
      <dt>Approved</dt><dd>{dateLabel(day, 0, true)}</dd>
      <dt>Promised by</dt><dd>{dateLabel(day, item.days, true)}</dd>
      <dt>Order value</dt><dd>{money(item.value, 2)}</dd>
      <dt>Predicted delay risk</dt><dd>{percent(item.risk)}</dd>
      {revealed && <><dt>Delivered</dt><dd>{dateLabel(day, item.days + item.delay, true)}</dd>
        <dt>Outcome</dt><dd><Arrival delay={item.delay} /></dd></>}
    </dl>
    <h3>{chosen ? 'In the priority queue' : 'Outside daily capacity'}</h3>
    <p>{policy === 'risk' ? 'Orders with higher predicted risk take the available slots first.' :
      'Orders with an earlier promised delivery date take the available slots first.'}
      {' '}Ties are resolved by order code.</p>
  </Dialog>
}

export default function Queue({ ranked, selected, day, revealed, policy }: QueueProps) {
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [page, setPage] = useState(0)
  const [detail, setDetail] = useState<Order>()
  const rows = showAll ? ranked : selected
  const filter = query.trim().replace(/^#/, '').toLowerCase()
  const matches = rows.filter(o => !filter ||
    [o.id, o.seller, o.category, o.from, o.to, states[o.from].name, states[o.to].name]
      .some(field => field.toLowerCase().includes(filter)))
  const pages = Math.ceil(matches.length / PAGE_SIZE)
  const current = Math.min(page, Math.max(pages - 1, 0))
  const start = current * PAGE_SIZE
  const ids = new Set(selected.map(o => o.id))

  return <section className="panel queue">
    <div className="panel-header">
      <h2>{showAll ? 'All orders' : 'Priority queue'} <span className="count">{rows.length}</span></h2>
      <div className="queue-tools">
        <label className="check"><input type="checkbox" checked={!showAll}
          onChange={event => { setShowAll(!event.target.checked); setPage(0) }} />
          <span><Check size={12} /></span>Selected only</label>
        <label className="search"><Search size={16} />
          <input type="search" placeholder="Search orders…" aria-label="Search orders, sellers, states or categories"
            value={query} onChange={event => { setQuery(event.target.value); setPage(0) }} />
          {query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={14} /></button>}
        </label>
        <button className="secondary export" aria-label="Export filtered queue to CSV" disabled={!matches.length}
          title="Download matching orders" onClick={() => exportQueue(matches, day, revealed)}>
          <Download size={16} /><span>Export</span>
        </button>
      </div>
    </div>
    <div className="table-wrap">
      <table>
        <thead><tr>
          <th>Order</th><th className="category">Category</th><th>Route</th>
          <th className="amount">Order value</th>
          <th className={'deadline ' + (policy === 'deadline' ? 'sorted' : '')}>Promised by{policy === 'deadline' && ' ↑'}</th>
          <th className={policy === 'risk' ? 'sorted' : ''}>Delay risk{policy === 'risk' && ' ↓'}</th>
          {revealed && <th>Outcome</th>}<th aria-label="Details" />
        </tr></thead>
        <tbody>
          {matches.slice(start, start + PAGE_SIZE).map(item =>
            <tr key={item.id} onClick={() => setDetail(item)}>
              <td><button className="order-link" aria-label={'Order details ' + item.id}>
                {showAll && ids.has(item.id) && <Check size={14} />}#{item.id}
              </button></td>
              <td className="category">{item.category}</td>
              <td><span className="route" title={states[item.from].name + ' to ' + states[item.to].name}>
                {item.from}<ArrowRight size={14} />{item.to}
              </span></td>
              <td className="amount">{money(item.value, 2)}</td>
              <td className="deadline">{dateLabel(day, item.days)}</td>
              <td><div className="risk">
                <span className="risk-track"><span style={{ width: percent(item.risk) }} /></span>
                {percent(item.risk)}
              </div></td>
              {revealed && <td><Arrival delay={item.delay} /></td>}
              <td className="chevron"><ChevronRight size={17} /></td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
    {!matches.length ? <div className="empty">
      No matching orders. <button onClick={() => { setQuery(''); setShowAll(true) }}>Show all orders</button>
    </div> : <div className="pagination">
      <span>{start + 1}–{Math.min(start + PAGE_SIZE, matches.length)} of {matches.length} orders</span>
      <div><button disabled={current === 0} aria-label="Previous page" onClick={() => setPage(current - 1)}>
        <ChevronLeft size={17} /></button>
        {current + 1} / {pages}
        <button disabled={current + 1 >= pages} aria-label="Next page" onClick={() => setPage(current + 1)}>
          <ChevronRight size={17} /></button>
      </div>
    </div>}
    {detail && <OrderDetails item={detail} day={day} chosen={ids.has(detail.id)} policy={policy}
      revealed={revealed} close={() => setDetail(undefined)} />}
  </section>
}
