import { useState } from 'react'
import { ArrowRight, Route } from 'lucide-react'
import states from './brazil.json'
import { type Order, type StateCode, money, percent, late } from './domain'

const codes = Object.keys(states) as StateCode[]

function flightPath(source: StateCode, destination: StateCode) {
  const { x, y } = states[source]
  const end = states[destination]
  const dx = end.x - x, dy = end.y - y
  if (source === destination) return `M${x},${y}c-35,-28 33,-42 0,0`
  return `M${x},${y}q${dx / 2 + dy * .33},${dy / 2 - dx * .33} ${dx},${dy}`
}

export function RouteMap({ orders, total, revealed }: { orders: Order[], total: number, revealed: boolean }) {
  const [hover, setHover] = useState<StateCode | null>(null)
  const endpoints = new Set(orders.map(o => o.to))
  const origins = new Set(orders.map(o => o.from))
  const volume = orders.reduce((sum, o) => sum + o.value, 0)
  const average = orders.reduce((sum, o) => sum + o.risk, 0) / orders.length
  const routes = [...new Map(orders.map(o => [o.from + o.to, o])).values()]
  const active = hover && orders.filter(o => o.to === hover)
  const related = (order: Order) => !hover || order.to === hover || order.from === hover
  return <section className="network" aria-label="Selected order routes">
    <div className="map-wrap" onMouseLeave={() => setHover(null)}>
      <svg className="map" viewBox="-20 -12 458 418" role="img"
        aria-label={`Orders from ${origins.size} origin states to ${endpoints.size} destination states in Brazil`}>
        <defs>
          <pattern id="grid" width="5.5" height="5.5" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".86" fill="#9696ff" opacity=".34" />
          </pattern>
          <linearGradient id="country" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#383971" /><stop offset="1" stopColor="#4a4889" />
          </linearGradient>
          <linearGradient id="arc" x1="0" y1="1" x2=".95" y2=".2">
            <stop stopColor="#b6a4ff" /><stop offset="1" stopColor="#72ffe1" />
          </linearGradient>
        </defs>
        <g strokeLinejoin="round">
          {codes.map(code => <g key={code} onMouseEnter={() => setHover(code)}>
            <path d={states[code].path} stroke="#7b7fb7" strokeWidth=".8"
              fill={hover === code ? '#6362aa' : endpoints.has(code) ? 'url(#country)' : '#2c305d'} />
            <path d={states[code].path} fill="url(#grid)" />
          </g>)}
        </g>
        <g className="overlays" fill="none">
          {routes.map(order => <path key={order.from + order.to}
            d={flightPath(order.from, order.to)} stroke="url(#arc)" strokeWidth="1.85"
            opacity={related(order) ? .94 : .12} />)}
          {codes.filter(c => endpoints.has(c) || origins.has(c)).map(code => {
            const { x, y } = states[code]
            const color = endpoints.has(code) ? '#70f5d9' : '#cbb5ff'
            return <g key={code} transform={`translate(${x},${y})`}
              opacity={!hover || routes.some(o => related(o) && (o.to === code || o.from === code)) ? 1 : .45}>
              <circle r="10" fill={color} opacity=".22" />
              {origins.has(code) && endpoints.has(code) && <circle r="7.5" stroke="#cbb5ff" strokeWidth="2" />}
              <circle r="4.3" fill={color} stroke="#efefff" strokeWidth="1.2" />
            </g>
          })}
        </g>
      </svg>
    </div>
    <div className="network-copy">
      <h2><Route size={19} />Priority routes</h2>
      <div>
        <div className="big-figure">{orders.length} <span>/ {total}</span></div>
        <p>orders selected</p>
      </div>
      <div className="map-stats">
        <div><small>Order value</small><strong>{money(volume)}</strong></div>
        <div><small>{revealed ? 'Arrived late' : 'Avg. delay risk'}</small>
          <strong>{revealed ? late(orders) + ' of ' + orders.length : percent(average)}</strong></div>
      </div>
      <div className="map-note">{hover && active
        ? <><b>{states[hover].name}</b> · {active.length} inbound</>
        : <><span className="node-key" />{origins.size} origin{origins.size !== 1 && 's'} <ArrowRight size={14} />
          <span className="node-key mint" />{endpoints.size} destination{endpoints.size !== 1 && 's'}</>}
      </div>
    </div>
    <span className="map-country">Brazil · By state</span>
  </section>
}
