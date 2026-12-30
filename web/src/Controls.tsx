import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, Gauge, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { CSSProperties } from 'react'
import { dateLabel, late, type Order, type Policy, policies } from './domain'

export function DayPicker({ dates, day, select }: {
  dates: string[], day: string, select: (day: string) => void
}) {
  const pos = dates.indexOf(day)
  return <div className="day-picker">
    <button aria-label="Previous available date" disabled={pos === 0} onClick={() => select(dates[pos - 1])}>
      <ChevronLeft size={17} />
    </button>
    <div className="date-value">
      <CalendarDays size={16} />{dateLabel(day, 0, true)}<ChevronDown size={14} />
      <select aria-label="Approval date" value={day} onChange={event => select(event.target.value)}>
        {dates.map(date => <option key={date} value={date}>{dateLabel(date, 0, true)}</option>)}
      </select>
    </div>
    <button aria-label="Next available date" disabled={pos === dates.length - 1}
      onClick={() => select(dates[pos + 1])}><ChevronRight size={17} /></button>
  </div>
}

type CapacityProps = { capacity: number, setCapacity: (value: number) => void }

export function Capacity({ capacity, setCapacity }: CapacityProps) {
  return <label className="capacity">
    <span>Daily capacity <strong>{capacity} {capacity === 1 ? 'order' : 'orders'}</strong></span>
    <input type="range" min="1" max="50" value={capacity}
      style={{ '--fill': ((capacity - 1) / 49) * 100 + '%' } as CSSProperties}
      onChange={event => setCapacity(Number(event.target.value))} aria-label="Daily capacity" />
    <span className="limits"><span>1</span><span>50</span></span>
  </label>
}

export function Controls({ capacity, setCapacity, policy, setPolicy, available }: CapacityProps & {
  policy: Policy, setPolicy: (value: Policy) => void, available: number
}) {
  return <section className="panel settings">
    <div className="panel-header">
      <h2><SlidersHorizontal size={18} />Dispatch rules</h2>
      <button className="plain" onClick={() => { setCapacity(20); setPolicy('risk') }}>
        <RotateCcw size={14} />Reset
      </button>
    </div>
    <Capacity capacity={capacity} setCapacity={setCapacity} />
    <div>
      <div className="field-name">Prioritize by</div>
      <div className="segments" role="group" aria-label="Priority strategy">
        {(['risk', 'deadline'] as const).map(rule =>
          <button key={rule} aria-pressed={policy === rule} onClick={() => setPolicy(rule)}>
            {rule === 'risk' ? <Gauge size={17} /> : <Clock3 size={16} />}{policies[rule]}
          </button>)}
      </div>
      <p className="explain">{capacity > available ? `Only ${available} eligible orders on this day.` :
        policy === 'risk' ? 'Highest predicted probability of a late delivery first.' :
          'Closest promised delivery date first.'}</p>
    </div>
  </section>
}

export function Outcomes({ orders, selected, alternate, other, openReport }: {
  orders: Order[], selected: Order[], alternate: Order[], other: Policy, openReport: () => void
}) {
  const captured = late(selected)
  const actual = late(orders)
  const diff = captured - late(alternate)
  return <section className="outcomes" role="status">
    <div><h2>{actual === 0 ? 'All deliveries arrived on time.' :
      `Your queue caught ${captured} of ${actual} late deliveries.`}</h2>
      <p>{policies[other]} would have caught {late(alternate)} with the same capacity.
        {diff !== 0 && ` Your queue found ${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'}.`}</p>
    </div>
    <button onClick={openReport}>Compare all dates <ChevronRight size={16} /></button>
  </section>
}
