import { useMemo, useRef, type KeyboardEvent } from 'react'
import { ChevronDown, MapPin, Route } from 'lucide-react'
import states from './brazil.json'
import { type Order, type StateCode, money, percent, late } from './domain'

const codes = (Object.keys(states) as StateCode[]).sort((a, b) => states[a].name.localeCompare(states[b].name, 'pt'))
const countInbound = (orders: Order[], code: StateCode) => orders.filter(o => o.to === code).length
const laneKey = (o: Order) => o.from + o.to

function flightPath(source: StateCode, destination: StateCode) {
  const { x, y } = states[source]
  const end = states[destination]
  const dx = end.x - x, dy = end.y - y
  if (source === destination) return `M${x},${y}c-47,-24 26,-52 0,0`
  return `M${x},${y}q${dx / 2 + dy * .33},${dy / 2 - dx * .33} ${dx},${dy}`
}

function lanes(orders: Order[]) {
  const routes = new Map<string, { from: StateCode, to: StateCode, count: number }>()
  for (const order of orders) {
    const key = laneKey(order)
    const lane = routes.get(key)
    if (lane) lane.count++
    else routes.set(key, { from: order.from, to: order.to, count: 1 })
  }
  return routes
}

function mapLabels(counts: Map<StateCode, number>, active: StateCode | null) {
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .filter(([, n], i) => n > 1 || (i === 0 && n > 0)).slice(0, 3).map(([code]) => code)
  const placed: { x: number, y: number }[] = []
  return (active ? [active] : top).map(code => {
    const { x, y } = states[code]
    const right = (x >= 275 && x < 345) || x < 110
    const cx = right ? Math.min(390, x + 76) : Math.max(36, x - 76)
    const cy = [0, 40, -40, 80, -80].map(offset => y - 10 + offset).find(candidate =>
      candidate >= 12 && candidate <= 379 &&
      placed.every(p => Math.abs(p.x - cx) >= 86 || Math.abs(p.y - candidate) >= 39)
    ) ?? y - 10
    placed.push({ x: cx, y: cy })
    return { code, x, y, cx, cy, count: counts.get(code) ?? 0 }
  })
}

type Props = {
  orders: Order[], selected: Order[], revealed: boolean, route: Order | null,
  preview: StateCode | null, destination: StateCode | null,
  select: (code: StateCode | null) => void, highlight: (code: StateCode | null) => void
}

export function RouteMap({ orders, selected, revealed, destination, preview, route, select, highlight }: Props) {
  const map = useRef<SVGSVGElement>(null)
  const inbound = useMemo(() => new Map(codes.map(code => [code, countInbound(orders, code)])), [orders])
  const counts = useMemo(() => new Map(codes.map(code => [code, countInbound(selected, code)])), [selected])
  const available = codes.filter(code => inbound.get(code))
  const shown = destination ? selected.filter(o => o.to === destination) : selected
  const total = destination ? inbound.get(destination)! : orders.length
  const volume = shown.reduce((sum, o) => sum + o.value, 0)
  const average = shown.length ? percent(shown.reduce((sum, o) => sum + o.risk, 0) / shown.length) : '—'
  const origins = new Set(shown.map(o => o.from))
  const endpoints = new Set(shown.map(o => o.to))
  const routes = lanes(selected)
  const active = route?.to ?? preview ?? destination
  const focus = route && laneKey(route)
  const chosen = !route || selected.includes(route)
  if (route && !routes.has(laneKey(route))) routes.set(laneKey(route), { from: route.from, to: route.to, count: 0 })
  const markers = new Set<StateCode>()
  for (const [key, lane] of routes) {
    if (focus ? key === focus : !active || lane.to === active) {
      markers.add(lane.from)
      markers.add(lane.to)
    }
  }
  if (active) markers.add(active)
  const toggle = (code: StateCode) => select(code === destination ? null : code)

  function onKey(event: KeyboardEvent<SVGGElement>, code: StateCode) {
    const index = available.indexOf(code)
    const last = available.length - 1
    let next = index
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowUp': next = index ? index - 1 : last; break
      case 'ArrowRight': case 'ArrowDown': next = index === last ? 0 : index + 1; break
      case 'Home': next = 0; break
      case 'End': next = last; break
      case 'Enter': case ' ': toggle(code); break
      case 'Escape': select(null); break
      default: return
    }
    event.preventDefault()
    if (next !== index) map.current?.querySelector<SVGGElement>('[data-state="' + available[next] + '"]')?.focus()
  }

  return <section className="network route-map" aria-label="Selected order routes">
    <div className="network-copy">
      <h2><Route size={19} />Priority routes</h2>
      <div aria-live="polite">
        <div className="big-figure">{shown.length} <span>/ {total}</span></div>
        <p>{shown.length === 1 ? 'order' : 'orders'} selected{destination && <span> for {destination}</span>}</p>
      </div>
      <div className="map-stats">
        <div><small>Order value</small><strong>{money(volume)}</strong></div>
        <div><small>{revealed ? 'Arrived late' : 'Avg. delay risk'}</small>
          <strong>{revealed && shown.length ? late(shown) + ' of ' + shown.length : average}</strong></div>
      </div>
      <label className="map-picker">
        <MapPin size={15} /><span>{destination ? states[destination].name : 'All destinations'}</span><ChevronDown size={15} />
        <select aria-label="Destination state" value={destination ?? ''}
          onChange={event => select(event.target.value as StateCode || null)}>
          <option value="">All destinations</option>
          {available.map(code => <option key={code} value={code}>
            {states[code].name} ({code}) · {counts.get(code)} of {inbound.get(code)} selected
          </option>)}
        </select>
      </label>
    </div>
    <div className="map-wrap" onPointerLeave={() => highlight(null)}>
      <span className="visually-hidden" id="map-keys">
        Use the arrow keys to browse destination states. Press Enter to filter the queue or Escape to clear.
      </span>
      <svg className="map" ref={map} viewBox="-20 -12 468 418" role="group"
        onPointerMove={event => { if (preview && event.target === event.currentTarget) highlight(null) }}
        aria-label="Filter by destination in Brazil" aria-describedby="map-keys">
        <defs>
          <pattern id="grid" width="5.5" height="5.5" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".86" fill="#9696ff" opacity=".34" />
          </pattern>
          <linearGradient id="country" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#383971" /><stop offset="1" stopColor="#4a4889" />
          </linearGradient>
          {[...routes].map(([key, { from, to }]) => <linearGradient key={key} id={'arc-' + key}
            gradientUnits="userSpaceOnUse" x1={states[from].x} y1={states[from].y}
            x2={states[to].x} y2={states[to].y - (from === to ? 27 : 0)}>
            <stop stopColor="#bcabff" /><stop offset="1" stopColor="#72ffe1" />
          </linearGradient>)}
        </defs>
        <g strokeLinejoin="round">
          {codes.map(code => {
            const enabled = !!inbound.get(code)
            const label = states[code].name + ', ' + counts.get(code) + ' of ' + inbound.get(code) + ' selected'
            return <g key={code} data-state={code} className={enabled ? 'map-state' : undefined}
              onPointerEnter={event => { if (event.pointerType !== 'touch') highlight(enabled ? code : null) }}
              onFocus={() => highlight(code)} onBlur={() => highlight(null)}
              role={enabled ? 'button' : undefined} aria-label={enabled ? label : undefined}
              aria-pressed={enabled ? destination === code : undefined}
              tabIndex={enabled ? (code === (destination ?? available[0]) ? 0 : -1) : undefined}
              onKeyDown={event => { if (enabled) onKey(event, code) }}
              onClick={() => { if (enabled) toggle(code) }}>
              <path d={states[code].path} stroke={active === code ? '#8df8e3' : '#8588bc'}
                strokeWidth={active === code ? '2' : '.85'}
                fill={active === code ? '#525890' : counts.get(code) ? 'url(#country)' : enabled ? '#2c305d' : '#242850'} />
              <path d={states[code].path} fill="url(#grid)" />
            </g>
          })}
        </g>
        <g className="overlays" fill="none" aria-hidden="true">
          {[...routes].map(([key, { from, to, count }]) => {
            const lit = focus ? key === focus : !active || to === active
            const path = flightPath(from, to)
            return <g key={key} opacity={lit ? 1 : .12}>
              <path d={path} stroke={!chosen && focus === key ? '#ffcd8a' : 'url(#arc-' + key + ')'}
                strokeWidth={focus === key ? 3.5 : 1.8 + Math.log2(Math.max(1, count)) * .7} />
              {lit && <path d={path} className={active ? 'route-flow' : 'route-trace'} pathLength={100} />}
            </g>
          })}
          {[...markers].map(code => {
            const { x, y } = states[code]
            const color = (active ? active === code : endpoints.has(code)) ? '#70f5d9' : '#cbb5ff'
            return <g key={code} transform={`translate(${x},${y})`}>
              <circle r="10" fill={color} opacity=".22" />
              {origins.has(code) && endpoints.has(code) && <circle r="7.5" stroke="#cbb5ff" strokeWidth="2" />}
              <circle r="4.3" fill={color} stroke="#efefff" strokeWidth="1.2" />
            </g>
          })}
        </g>
        <g aria-hidden="true">
          {mapLabels(counts, route?.to ?? destination).map(({ code, x, y, cx, cy, count }) =>
            <g key={code} className="map-tag" onClick={() => toggle(code)}
              onPointerEnter={event => { if (event.pointerType !== 'touch') highlight(code) }}>
              <path d={`M${x},${y}L${cx},${cy}`} stroke="#9cd2e2" fill="none" />
              <rect x={cx - 36} y={cy - 15} width="72" height="30" rx="8" />
              <text x={cx} y={cy} dominantBaseline="central" textAnchor="middle">{code}<tspan dx="7">{count}</tspan></text>
            </g>)}
        </g>
      </svg>
    </div>
    <div className="map-key">
      {route ? <><b>{route.from} → {route.to}</b><span>{chosen ? '#' + route.id : 'Outside queue'}</span></>
        : preview ? <><b>{states[preview].name}</b><span>{counts.get(preview)} of {inbound.get(preview)} selected</span></>
          : <><span><i className="node-key" />{origins.size} origin{origins.size !== 1 && 's'}</span>
            <span><i className="node-key mint" />{endpoints.size} destination{endpoints.size !== 1 && 's'}</span></>}
    </div>
  </section>
}
