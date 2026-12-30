import { useMemo, useState } from 'react'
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
  const { capacity, policy, day, destination } = plan
  const ranked = useMemo(() => ({ risk: rank(orders, 'risk'), deadline: rank(orders, 'deadline') }), [orders])
  const queues = useMemo(() => ({
    risk: ranked.risk.slice(0, capacity), deadline: ranked.deadline.slice(0, capacity),
  }), [ranked, capacity])
  const selected = queues[policy]
  const other = policy === 'risk' ? 'deadline' : 'risk'

  function change(changes: Partial<Plan>) {
    setRoute(null)
    setPreview(null)
    update(changes)
  }

  function previewState(code: StateCode | null) {
    if (code) setRoute(null)
    setPreview(code)
  }

  return <>
    <div className="planner-grid">
      <RouteMap selected={selected} orders={orders} destination={destination} revealed={revealed}
        select={code => change({ destination: code })} route={route} preview={preview} highlight={previewState} />
      <Controls capacity={capacity} setCapacity={n => change({ capacity: n })} policy={policy}
        setPolicy={rule => change({ policy: rule })} available={orders.length}
        reset={() => change({ capacity: 20, policy: 'risk', destination: null })} />
    </div>
    {revealed && <Outcomes orders={orders} selected={selected} other={other} filtered={!!destination}
      alternate={queues[other]} openReport={openReport} />}
    {destination && <DestinationComparison code={destination} plan={plan} orders={orders} revealed={revealed}
      update={change} queues={queues} />}
    <Queue day={day} ranked={ranked[policy]} selected={selected} policy={policy} revealed={revealed}
      destination={destination} preview={preview} highlight={setRoute} inspect={inspect} />
  </>
}
