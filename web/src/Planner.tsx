import { useEffect, useMemo, useState } from 'react'
import { MapPin, X } from 'lucide-react'
import states from './brazil.json'
import { Controls, Outcomes } from './Controls'
import CopyLink from './CopyLink'
import { late, percent, policies, rank, type Order, type Policy, type StateCode } from './domain'
import { plannerPath, type Plan } from './plannerLink'
import Queue from './Queue'
import { RouteMap } from './RouteMap'
import './planner.css'

type Props = {
  plan: Plan
  orders: Order[]
  revealed: boolean
  update: (changes: Partial<Plan>) => void
  inspect: (id: string) => void
  openReport: () => void
}

function DestinationComparison({ code, plan, orders, revealed, update, queues }: Pick<Props, 'plan' | 'orders' | 'revealed' | 'update'> & {
  code: StateCode, queues: Record<Policy, Order[]>
}) {
  const local = orders.filter(o => o.to === code)
  const path = plannerPath(plan)
  return <section className="panel destination-report" aria-label="Destination comparison">
    <div>
      <h2><MapPin size={18} />{states[code].name} <span>{code}</span></h2>
      <p>{local.length} {local.length === 1 ? 'order' : 'orders'}{revealed && ' · ' + late(local) + ' arrived late'}</p>
    </div>
    <div className="slot-chart" role="group" aria-label="Share of nationwide slots going to this destination">
      {(['risk', 'deadline'] as const).map(rule => {
        const picks = queues[rule].filter(o => o.to === code)
        const total = queues[rule].length
        return <div key={rule} aria-current={plan.policy === rule} className={'slots-' + rule}>
          <span>{policies[rule]}</span>
          <div className="slot-track"><i style={{ width: percent(picks.length / total) }} /></div>
          <strong>{picks.length} of {total} {total === 1 ? 'slot' : 'slots'}</strong>
          {revealed && <span>{late(picks)} late</span>}
        </div>
      })}
    </div>
    <div className="destination-actions">
      <CopyLink key={path} path={path} label="Destination link" />
      <button className="secondary" onClick={() => update({ destination: null })}>
        <X size={15} />Clear filter
      </button>
    </div>
  </section>
}

export default function Planner({ plan, update, orders, revealed, inspect, openReport }: Props) {
  const [preview, setPreview] = useState<StateCode | null>(null)
  const [route, setRoute] = useState<Order | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const { capacity, policy, day, destination } = plan
  const ranked = useMemo(() => ({ risk: rank(orders, 'risk'), deadline: rank(orders, 'deadline') }), [orders])
  const queues = useMemo(() => ({
    risk: ranked.risk.slice(0, capacity), deadline: ranked.deadline.slice(0, capacity),
  }), [ranked, capacity])
  const selected = queues[policy]
  const missed = revealed ? ranked[policy].slice(selected.length)
    .filter(order => order.delay > 0 && (!destination || order.to === destination)) : []
  const inReview = reviewing && revealed && missed.length > 0

  useEffect(() => { if (!revealed) setReviewing(false) }, [revealed])

  function showReview(open: boolean) {
    setReviewing(open)
    requestAnimationFrame(() => {
      const queue = document.getElementById('dispatch-queue')
      queue?.focus({ preventScroll: true })
      queue?.scrollIntoView({ block: 'start' })
    })
  }

  function change(changes: Partial<Plan>) {
    setRoute(null)
    setPreview(null)
    setReviewing(false)
    update(changes)
  }

  function previewState(code: StateCode | null) {
    if (code) setRoute(null)
    setPreview(code)
  }

  return <>
    <div id="dispatch-results" aria-live="polite">
      {revealed && <Outcomes queues={queues} policy={policy} destination={destination} missed={missed.length}
        review={() => showReview(true)} openReport={openReport} />}
    </div>
    <div className="planner-grid">
      <RouteMap selected={selected} orders={orders} destination={destination} revealed={revealed}
        select={code => change({ destination: code })} route={route} preview={preview} highlight={previewState} />
      <Controls capacity={capacity} setCapacity={n => change({ capacity: n })} policy={policy}
        setPolicy={rule => change({ policy: rule })} available={orders.length}
        reset={() => change({ capacity: 20, policy: 'risk', destination: null })} />
    </div>
    {destination && <DestinationComparison code={destination} plan={plan} orders={orders} revealed={revealed}
      update={change} queues={queues} />}
    <Queue key={inReview ? 'missed' : 'priority'} day={day} ranked={ranked[policy]} selected={selected}
      missed={inReview ? missed : undefined} closeReview={() => showReview(false)} policy={policy} revealed={revealed}
      destination={destination} preview={preview} highlight={setRoute} inspect={inspect} />
  </>
}
