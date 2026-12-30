import { ArrowDown, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { CSSProperties } from 'react'
import CopyLink from './CopyLink'
import { dateLabel, type Order, type Policy, policies, policyKeys, type StateCode } from './domain'
import { plannerPath, type Plan } from './plannerLink'

export function DayPicker({ dates, day, select, label = 'Approval date' }: {
  dates: string[], day: string, select: (day: string) => void, label?: string
}) {
  const pos = dates.indexOf(day)
  return <div className="day-picker">
    <button aria-label="Previous available date" disabled={pos === 0} onClick={() => select(dates[pos - 1])}>
      <ChevronLeft size={17} />
    </button>
    <div className="date-value">
      <CalendarDays size={16} />{dateLabel(day, 0, true)}<ChevronDown size={14} />
      <select aria-label={label} value={day} onChange={event => select(event.target.value)}>
        {dates.map(date => <option key={date} value={date}>{dateLabel(date, 0, true)}</option>)}
      </select>
    </div>
    <button aria-label="Next available date" disabled={pos === dates.length - 1}
      onClick={() => select(dates[pos + 1])}><ChevronRight size={17} /></button>
  </div>
}

type CapacityProps = { capacity: number, setCapacity: (value: number) => void }

export function Slider({ label, min, max, value, display, change }: {
  label: string, min: number, max: number, value: number, display: string, change: (value: number) => void
}) {
  return <label className="capacity">
    <span>{label} <strong>{display}</strong></span>
    <input type="range" min={min} max={max} value={value}
      style={{ '--fill': ((value - min) / (max - min)) * 100 + '%' } as CSSProperties}
      onChange={event => change(Number(event.target.value))} aria-label={label} aria-valuetext={display} />
    <span className="limits"><span>{min}</span><span>{max}</span></span>
  </label>
}

export function Capacity({ capacity, setCapacity }: CapacityProps) {
  return <Slider label="Daily capacity" min={1} max={50} value={capacity} change={setCapacity}
    display={capacity + (capacity === 1 ? ' order' : ' orders')} />
}

export function Controls({ plan, available, update }: {
  plan: Plan, available: number, update: (changes: Partial<Plan>) => void
}) {
  const { capacity, policy } = plan
  const path = plannerPath(plan)
  return <section className="panel settings">
    <div className="panel-header">
      <h2><SlidersHorizontal size={18} />Your picks</h2>
      <div className="plan-tools">
        <CopyLink key={path} path={path} label="Dispatch plan link" />
        <button className="plain" onClick={() => update({ capacity: 20, policy: 'transit', destination: null })}>
          <RotateCcw size={14} />Reset
        </button>
      </div>
    </div>
    <Capacity capacity={capacity} setCapacity={capacity => update({ capacity })} />
    <div>
      <div className="field-name">Who gets a spot?</div>
      <div className="segments" role="group" aria-label="Priority strategy">
        {policyKeys.map(rule =>
          <button key={rule} className={'pick-' + rule} aria-pressed={policy === rule} onClick={() => update({ policy: rule })}>
            {policies[rule]}
          </button>)}
      </div>
      <p className="explain">{capacity > available ? `Only ${available} orders were ready that day.` :
        policy === 'transit' ? 'Long trips with little time left go first. Above 1×, the trip may take longer than the time available.' :
        policy === 'risk' ? 'The original model ranks orders by their chance of arriving late.' :
          'Orders due soonest go first.'}</p>
    </div>
  </section>
}

export function Outcomes({ queues, policy, destination, missed, review, openReport }: {
  queues: Record<Policy, Order[]>, policy: Policy, destination: StateCode | null,
  missed: number, review: () => void, openReport: () => void
}) {
  const flagged = (o: Order) => o.delay > 0 && (!destination || o.to === destination)
  const captured = queues[policy].filter(flagged).length
  const actual = captured + missed
  return <section className="outcomes" aria-label="Dispatch outcomes">
    <div>
      <h2>{destination && destination + ' · '}{actual === 0 ? 'All deliveries arrived on time.'
        : actual === 1 ? `Your queue ${captured ? 'caught' : 'missed'} the only late delivery.`
        : `Your queue caught ${captured} of ${actual} late deliveries.`}</h2>
      <p>Each bar is one pick. The tall ones arrived late{destination && ' in ' + destination}.</p>
    </div>
    <div className="rank-comparison">
      {policyKeys.map(rule => {
        const slots = queues[rule].map(flagged)
        const ranks = slots.flatMap((hit, i) => hit ? [i + 1] : [])
        return <div key={rule} className={'slots-' + rule} aria-current={policy === rule}>
          <span>{policies[rule]}</span>
          <div className="slot-marks" role="img" aria-label={ranks.length
            ? 'Late deliveries at ranks ' + ranks.join(', ') : 'No late deliveries flagged'}>
            {slots.map((hit, i) => <i key={i} className={hit ? 'flagged' : undefined} />)}
          </div>
          <strong>{ranks.length}</strong>
        </div>
      })}
    </div>
    <div className="outcome-actions">
      {missed > 0 && <button className="secondary" onClick={review} aria-controls="dispatch-queue">
        Review {missed} missed <ArrowDown size={15} />
      </button>}
      <button onClick={openReport}>Compare all dates <ChevronRight size={15} /></button>
    </div>
  </section>
}
