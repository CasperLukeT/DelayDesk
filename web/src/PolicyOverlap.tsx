import { useEffect, useState } from 'react'
import { Blend, Download } from 'lucide-react'
import { Pie, PieChart } from 'recharts'
import { downloadCsv, format, inPeriod, percent, periods, policies, type LateOrder, type Period } from './domain'
import './overlap.css'

const rules = ['transit', 'deadline'] as const
const colors = { transit: 'var(--mint)', deadline: 'var(--deadline)', both: 'var(--lavender)', neither: '#564b70' }
const labels = {
  transit: 'Travel time only', both: 'Both queues', deadline: 'Earliest deadline only', neither: 'Neither queue',
}

function selection({ transitRank, deadlineRank }: LateOrder, capacity: number) {
  if (transitRank <= capacity) return deadlineRank <= capacity ? 'both' : 'transit'
  return deadlineRank <= capacity ? 'deadline' : 'neither'
}

function breakdown(rows: LateOrder[], capacity: number) {
  const counts = { transit: 0, both: 0, deadline: 0, neither: 0 }
  const sp = { name: 'São Paulo', late: 0, transit: 0, deadline: 0 }
  const other = { name: 'Other states', late: 0, transit: 0, deadline: 0 }
  for (const row of rows) {
    const group = row.order.to === 'SP' ? sp : other
    const pick = selection(row, capacity)
    counts[pick]++
    group.late++
    if (pick === 'transit' || pick === 'both') group.transit++
    if (pick === 'deadline' || pick === 'both') group.deadline++
  }
  const slices = (Object.keys(labels) as (keyof typeof labels)[]).map(key => ({
    name: labels[key], count: counts[key], fill: colors[key],
  }))
  return { slices, sp, other }
}

function Lead({ transit, deadline, where }: { transit: number, deadline: number, where: string }) {
  if (transit === deadline) return <span>Both rules flagged {transit} {where}.</span>
  const winner = transit > deadline ? policies.transit : policies.deadline
  return <span>{winner} flagged <strong>{Math.abs(transit - deadline)} more</strong> {where}.</span>
}

function exportRanks(rows: LateOrder[], capacity: number, period: Period) {
  downloadCsv(`delaydesk-overlap-${period}-${capacity}.csv`, [
    ['approved_on', 'order', 'origin', 'destination', 'days_late', 'transit_rank', 'deadline_rank', 'daily_limit', 'flagged_by'],
    ...rows.map(row => [
      row.date, row.order.id, row.order.from, row.order.to, row.order.delay,
      row.transitRank, row.deadlineRank, capacity, selection(row, capacity),
    ]),
  ])
}

export function PolicyOverlap({ lateOrders, capacity }: { lateOrders: LateOrder[], capacity: number }) {
  const [period, setPeriod] = useState<Period>('all')
  const rows = lateOrders.filter(row => inPeriod(row.date, period))
  const { slices, sp, other } = breakdown(rows, capacity)
  const peak = Math.max(1, sp.transit, sp.deadline, other.transit, other.deadline)

  useEffect(() => {
    if (location.hash === '#performance/overlap') {
      document.getElementById('performance/overlap')?.scrollIntoView({ block: 'center' })
    }
  }, [])

  return <section id="performance/overlap" className="panel overlap" aria-labelledby="overlap-title">
    <div className="panel-header">
      <div>
        <h2 id="overlap-title"><Blend size={19} />Did the queues flag the same delays?</h2>
        <p>Daily limit of {capacity} {capacity === 1 ? 'order' : 'orders'} across Brazil.</p>
      </div>
      <div className="segments" role="group" aria-label="Queue overlap period">
        {(Object.keys(periods) as Period[]).map(key => <button key={key} aria-pressed={period === key}
          onClick={() => setPeriod(key)}>{periods[key]}</button>)}
      </div>
    </div>
    <div className="overlap-grid">
      <div className="overlap-picks">
        <div className="overlap-ring">
          <div aria-hidden="true">
            <PieChart width={160} height={160} accessibilityLayer={false}>
              <Pie data={slices} dataKey="count" rootTabIndex={-1} innerRadius={58} outerRadius={78} stroke="none"
                startAngle={90} endAngle={-270} isAnimationActive={false} />
            </PieChart>
          </div>
          <div><strong>{format(rows.length)}</strong>late orders</div>
        </div>
        <dl>{slices.map(({ name, fill, count }) => <div key={name}>
          <dt><i style={{ background: fill }} />{name}</dt>
          <dd>{format(count)}</dd>
        </div>)}</dl>
      </div>
      <div className="overlap-states">
        <div className="legend" aria-hidden="true">
          {rules.map(rule => <span key={rule}><i style={{ background: colors[rule] }} />{policies[rule]}</span>)}
        </div>
        {[sp, other].map(group => <div className="overlap-pair" key={group.name}>
          <h3>{group.name}<span>{group.late} late</span></h3>
          {rules.map(rule => <div key={rule}>
            <span className="visually-hidden">{policies[rule]} </span>
            <div className="overlap-track"><i style={{ width: percent(group[rule] / peak), background: colors[rule] }} /></div>
            <b>{group[rule]}</b>
          </div>)}
        </div>)}
      </div>
    </div>
    <div className="panel-header overlap-result">
      <p role="status"><Lead {...sp} where="in São Paulo" /> <Lead {...other} where="elsewhere" /></p>
      <button className="secondary" disabled={!rows.length} onClick={() => exportRanks(rows, capacity, period)}>
        <Download size={15} />Export {format(rows.length)} late orders
      </button>
    </div>
  </section>
}
