import { lazy, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { Activity, ArrowRight, BarChart3, ChartNoAxesCombined, Layers, ScanSearch } from 'lucide-react'
import { compare, format, percent, type Policy, type Replay } from './domain'
import PageIntro from './PageIntro'
import { Capacity, DayPicker } from './Controls'
import { Coverage } from './Coverage'
import { PolicyOverlap } from './PolicyOverlap'
import { plannerPath } from './plannerLink'
import './trend.css'

const Segments = lazy(() => import('./Segments'))
const Monitor = lazy(() => import('./Monitor'))
const Audit = lazy(() => import('./Audit'))

const series = [
  { key: 'transit', name: 'Travel time', color: 'var(--mint)' },
  { key: 'deadline', name: 'Earliest deadline', color: 'var(--deadline)' },
  { key: 'risk', name: 'Delay risk', color: 'var(--risk)' },
  { key: 'random', name: 'Random, expected', color: '#a298b9' },
] as const

type PolicyProps = { data: Replay, policy: Policy, capacity: number, setCapacity: (n: number) => void }
const titles = {
  performance: 'Delivery results', segments: 'Where delays clustered',
  monitor: 'Forecast monitor', audit: 'Model audit',
}
type View = keyof typeof titles

export default function Performance({ view, navigate, ...props }: PolicyProps & {
  view: View, navigate: (page: View) => void
}) {
  const { days, metrics } = props.data
  return <>
    <PageIntro title={titles[view]} lead={
      view === 'monitor' ? 'Step through each morning to see when delays first climbed above the forecast.'
        : view === 'audit' ? 'Which approach spotted the most delays with the same daily limit?'
        : view === 'segments' ? 'Compare delays in July and August by place, product or seller.'
        : <>Compare express shipping choices for <strong>{format(metrics.orders)} orders</strong> over {Object.keys(days).length} days.</>
    }>
      <div className="segments report-tabs" role="group" aria-label="Performance view">
        <button aria-pressed={view === 'performance'} onClick={() => navigate('performance')}>
          <ChartNoAxesCombined size={17} />Compare
        </button>
        <button aria-pressed={view === 'segments'} onClick={() => navigate('segments')}>
          <Layers size={16} />Segments
        </button>
        <button aria-pressed={view === 'monitor'} onClick={() => navigate('monitor')}>
          <Activity size={17} />Monitor
        </button>
        <button aria-pressed={view === 'audit'} onClick={() => navigate('audit')}>
          <ScanSearch size={16} />Model audit
        </button>
      </div>
    </PageIntro>
    {view === 'monitor' ? <Monitor days={days} />
      : view === 'performance' ? <PolicyReport {...props} />
      : view === 'segments' ? <Segments data={props.data} /> : <Audit {...props} />}
  </>
}

function PolicyTrend({ report, capacity, policy }: Pick<PolicyProps, 'capacity' | 'policy'> & {
  report: ReturnType<typeof compare>
}) {
  const [daily, setDaily] = useState(false)
  const [index, setIndex] = useState<number | null>(null)
  const points = daily ? report.daily : report.chart
  const dates = points.map(point => point.date)
  const gaps = report.daily.map(point => Math.abs(point.deadline - point.transit))
  const largest = gaps.indexOf(Math.max(...gaps))
  const cursor = index ?? (daily ? largest : points.length - 1)
  const point = points[cursor]
  const dayLink = plannerPath({ day: point.date, policy, capacity, destination: null })
  const label = (daily ? '' : 'Through ') + point.day + ' · ' + point.late +
    (point.late === 1 ? ' late delivery' : ' late deliveries')

  function showDay(byDay: boolean) {
    setDaily(byDay)
    setIndex(null)
  }

  return <section className="panel trend" aria-label="Late orders flagged">
    <div className="trend-header">
      <div>
        <h2><BarChart3 size={20} />Late orders flagged</h2>
        <p>{label}</p>
      </div>
      <div className="segments" role="group" aria-label="Chart period">
        <button aria-pressed={!daily} onClick={() => showDay(false)}>Cumulative</button>
        <button aria-pressed={daily} onClick={() => showDay(true)}>Daily</button>
      </div>
    </div>
    <div className="legend" id="trend-values">
      {series.map(item => <span key={item.key}>
        <i style={{ background: item.color }} />{item.name}
        <b>{item.key === 'random' ? point.random.toFixed(1) : point[item.key]}</b>
      </span>)}
    </div>
    <div className="trend-plot">
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={208}>
          <LineChart data={points} margin={{ left: 0, right: 12, top: 10, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} stroke="var(--muted)" minTickGap={23} tickMargin={12} />
            <YAxis width={32} tickLine={false} axisLine={false} stroke="var(--muted)" allowDecimals={false} />
            <ReferenceLine x={point.day} stroke="#8e94ad" strokeDasharray="3 3" />
            {series.map(({ key, name, color }) =>
              <Line key={key} type="linear" dataKey={key} name={name} stroke={color} dot={false}
                strokeDasharray={key === 'random' ? '4 4' : undefined} isAnimationActive={false} strokeWidth={2.5} />)}
            {series.map(({ key, color }) =>
              <ReferenceDot key={key} x={point.day} y={point[key]} r={5} stroke="var(--panel)" fill={color} strokeWidth={2} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <input type="range" min={0} max={dates.length - 1} value={cursor} aria-label="Inspect dispatch day"
        aria-valuetext={label} aria-describedby="trend-values" onChange={event => setIndex(Number(event.target.value))} />
    </div>
    <div className="trend-actions">
      <DayPicker day={point.date} dates={dates} select={date => setIndex(dates.indexOf(date))} />
      <button onClick={() => showDay(true)} title="Day with the largest difference between travel time and deadline">
        Largest gap
      </button>
      <a href={dayLink} onClick={() => window.scrollTo(0, 0)}>Open day <ArrowRight size={15} /></a>
    </div>
  </section>
}

function PolicyReport({ data, capacity, policy, setCapacity }: PolicyProps) {
  const { metrics: m, days } = data
  const report = useMemo(() => compare(days, capacity), [days, capacity])
  const diff = report.deadline - report.transit
  return <>
    <div className="report-layout">
      <PolicyTrend report={report} capacity={capacity} policy={policy} />
      <section className="panel comparison">
        <h2>Which rule won over {report.daily.length} days?</h2>
        <Capacity capacity={capacity} setCapacity={setCapacity} />
        {series.map(({ key, name, color }) => <div key={key} className="comparison-row">
          <span><i style={{ background: color }} />{name}</span>
          <strong>{key === 'random' ? report.chart.at(-1)!.random.toFixed(1) : report[key]}</strong>
        </div>)}
        <p role="status">{diff === 0 ? 'Travel time and deadline tied.' :
          `${diff > 0 ? 'Earliest deadline' : 'Travel time'} caught ${Math.abs(diff)} more late orders than ${diff > 0 ? 'travel time' : 'earliest deadline'}.`}
          {' '}Each rule picked {format(report.slots)} orders. In total, {format(m.late)} of the {format(m.orders)} deliveries arrived late.</p>
      </section>
    </div>
    <PolicyOverlap lateOrders={report.lateOrders} capacity={capacity} />
    {data.coverage && <Coverage counts={data.coverage} />}
    <details className="panel diagnostics">
      <summary>How reliable was the original risk forecast?</summary>
      <div className="metric-list">
        <div>Actual late rate<strong>{percent(m.late / m.orders)}</strong></div>
        <div>Mean predicted risk<strong>{percent(m.predictedRate)}</strong></div>
        <div>ROC AUC<strong>{m.auc.toFixed(3)}</strong></div>
        <div>Average precision<strong>{percent(m.ap)}</strong></div>
        <div>Brier score<strong>{m.brier.toFixed(4)}</strong></div>
      </div>
      <p>The original classifier used {format(m.train)} earlier orders for training and {format(m.calibration)} May
        orders for calibration. It scores orders at approval, but the original study chose completed
        deliveries in hindsight. Some had yet to arrive when the model would have been trained.</p>
      <p>Open the <a href="#audit" onClick={() => window.scrollTo(0, 0)}>model audit</a> to see what changes
        when training uses only deliveries already recorded. Compare a simpler model and see how ties
        affect the deadline rule.</p>
      <p>Which delays could the team have seen on 7 August? Start the{' '}
        <a href="#monitor/2018-08-07/SP" onClick={() => window.scrollTo(0, 0)}>morning replay</a> and
        step forward to see when São Paulo first crossed the alert threshold.</p>
    </details>
  </>
}
