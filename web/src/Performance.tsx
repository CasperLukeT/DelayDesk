import { lazy, useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, ChartNoAxesCombined, Layers } from 'lucide-react'
import { compare, format, percent, type Replay } from './domain'
import { Capacity } from './Controls'
import { Coverage } from './Coverage'

const Segments = lazy(() => import('./Segments'))

const series = [
  { key: 'deadline', name: 'Earliest deadline', color: '#097969' },
  { key: 'risk', name: 'Delay risk', color: '#6046e9' },
  { key: 'random', name: 'Random, expected', color: '#8591a7' },
] as const

type PolicyProps = { data: Replay, capacity: number, setCapacity: (n: number) => void }
type View = 'performance' | 'segments'

export default function Performance({ view, navigate, ...props }: PolicyProps & {
  view: View, navigate: (page: View) => void
}) {
  const { days, metrics } = props.data
  const policies = view === 'performance'
  return <>
    <div className="page-title">
      <div>
        <h1>{policies ? 'Policy performance' : 'Where delays clustered'}</h1>
        <p>1 July – 26 August 2018 · {Object.keys(days).length} active days · {format(metrics.orders)} orders</p>
      </div>
      <div className="segments report-tabs" role="group" aria-label="Performance view">
        <button aria-pressed={policies} onClick={() => navigate('performance')}>
          <ChartNoAxesCombined size={17} />Policies
        </button>
        <button aria-pressed={!policies} onClick={() => navigate('segments')}>
          <Layers size={16} />Segments
        </button>
      </div>
    </div>
    {policies ? <PolicyReport {...props} /> : <Segments data={props.data} />}
  </>
}

function PolicyReport({ data, capacity, setCapacity }: PolicyProps) {
  const { metrics: m, days } = data
  const report = useMemo(() => compare(days, capacity), [days, capacity])
  const diff = report.deadline - report.risk
  return <>
    <div className="report-layout">
      <section className="panel trend">
        <h2><BarChart3 size={20} />Late orders flagged over time</h2>
        <p>Cumulative count at the same daily capacity</p>
        <div className="legend">
          {series.map(item => <span key={item.key}><i style={{ background: item.color }} />{item.name}</span>)}
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={report.chart} margin={{ left: -20, right: 12, top: 10, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#ececf5" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={30} tickMargin={12} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#e8e9f2' }} />
            {series.map(({ key, name, color }) =>
              <Line key={key} type="linear" dataKey={key} name={name} stroke={color}
                dot={false} strokeDasharray={key === 'random' ? '4 4' : undefined}
                isAnimationActive={false} strokeWidth={2.6} />)}
          </LineChart>
        </ResponsiveContainer>
      </section>
      <section className="panel comparison">
        <h2>Which rule worked best?</h2>
        <Capacity capacity={capacity} setCapacity={setCapacity} />
        {series.map(({ key, name, color }) => <div key={key} className="comparison-row">
          <span><i style={{ background: color }} />{name}</span>
          <strong>{report[key]}</strong>
        </div>)}
        <p role="status">{diff === 0 ? 'Both policies tied.' :
          `${diff > 0 ? 'Earliest deadline' : 'Delay risk'} caught ${Math.abs(diff)} more late orders.`}
          {' '}Each policy used {format(report.slots)} slots across {format(m.late)} actual late deliveries
          and {format(m.orders - m.late)} on-time deliveries.</p>
      </section>
    </div>
    {data.coverage && <Coverage counts={data.coverage} />}
    <section className="panel diagnostics">
      <h2>Model checks</h2>
      <div className="metric-list">
        <div>Actual late rate<strong>{percent(m.late / m.orders)}</strong></div>
        <div>Mean predicted risk<strong>{percent(m.predictedRate)}</strong></div>
        <div>ROC AUC<strong>{m.auc.toFixed(3)}</strong></div>
        <div>Average precision<strong>{percent(m.ap)}</strong></div>
        <div>Brier score<strong>{m.brier.toFixed(4)}</strong></div>
      </div>
      <p>We trained XGBoost on {format(m.train)} approvals before April 2018, calibrated probabilities on
        {' '}{format(m.calibration)} May orders, then replayed July and August. Predictions use only information
        available at approval. A random queue would catch roughly {report.random} late deliveries on average
        at this capacity, accounting for the number of late orders on each day.</p>
      <p>The highest score on an individual order does not guarantee a better daily queue.
        Use the top chart to compare decisions. Flagging a delay does not prove that paying for faster
        shipping would prevent it.</p>
    </section>
  </>
}
