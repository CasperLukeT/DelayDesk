import { useMemo } from 'react'
import { compare, late, percent, policies, type Replay } from './domain'
import { baselineQueues, rules } from './budget'
import type { Topic } from './assistantData'

type Row = { label: string, values: number[], tone?: string }
type Chart = { title: string, rows: Row[], legend?: string[], unit?: 'percent' }

function comparison(key: Topic, days: Replay['days']): Chart | null {
  const months = [
    { label: '1–31 Jul', prefix: '2018-07' },
    { label: '1–26 Aug', prefix: '2018-08' },
  ]
  const month = (prefix: string) => Object.fromEntries(
    Object.entries(days).filter(([date]) => date.startsWith(prefix)),
  )
  const slots = 20

  if (key === 'august') return {
    title: 'Late deliveries flagged',
    legend: [policies.transit, policies.deadline],
    rows: months.map(({ label, prefix }) => {
      const { transit, deadline } = compare(month(prefix), slots)
      return { label, values: [transit, deadline] }
    }),
  }
  if (key === 'priority' || key === 'baseline') {
    const { transit, risk, deadline, random } = compare(days, slots)
    return {
      title: 'Late deliveries flagged over the full replay',
      rows: [
        { label: policies.transit, values: [transit] },
        { label: policies.deadline, values: [deadline], tone: 'accent' },
        { label: policies.risk, values: [risk] },
        { label: 'Random, expected', values: [random], tone: 'slate' },
      ],
    }
  }
  if (key === 'route') {
    const delays = Object.values(days).flat().filter(order => order.to === 'SP' && order.delay > 0)
    const local = delays.filter(order => order.from === 'SP').length
    return {
      title: 'Late deliveries to São Paulo state by origin',
      rows: [
        { label: 'São Paulo', values: [local], tone: 'accent' },
        { label: 'All other states', values: [delays.length - local] },
      ],
    }
  }
  if (key === 'seller') return {
    title: 'Late rate for seller 664C29A9', unit: 'percent',
    rows: months.map(({ label, prefix }) => {
      const orders = Object.values(month(prefix)).flat().filter(order => order.seller === '664C29A9')
      return { label, values: [late(orders) / orders.length], tone: 'accent' }
    }),
  }
  if (key === 'forecast') return {
    title: 'Delays among selected orders',
    legend: ['Forecast', 'Recorded'],
    rows: baselineQueues(days, slots).map(queue => ({
      label: rules[queue.policy], values: [queue.forecast, queue.recorded],
    })),
  }
  if (key === 'cost') return {
    title: 'Delays to prevent at R$ 4 per upgrade and R$ 80 per delay', unit: 'percent',
    rows: baselineQueues(days, slots).map(queue => ({
      label: rules[queue.policy], values: [queue.breakEven],
      tone: queue.policy === 'deadline' ? 'accent' : 'lilac',
    })),
  }
  return null
}

export default function AnswerChart({ topic, days }: { topic: Topic, days: Replay['days'] }) {
  const chart = useMemo(() => comparison(topic, days), [topic, days])
  if (!chart) return null
  const { title, rows, legend, unit } = chart
  const peak = unit === 'percent' ? 1 : Math.max(...rows.flatMap(row => row.values), 1)
  return <figure className="answer-chart" aria-label={title}>
    <figcaption>
      <strong>{title}</strong>
      {legend && <span>{legend.map(name => <span key={name}><i />{name}</span>)}</span>}
    </figcaption>
    {rows.map(({ label, values, tone }) => <div className="bar-row" key={label}>
      <span>{label}</span>
      <div>{values.map((value, i) => <div className={'answer-bar ' + (tone ?? (i ? 'accent' : 'lilac'))} key={i}>
        <div><i style={{ width: percent(value / peak) }} /></div>
        {legend && <span className="bar-key">{legend[i]} </span>}
        <b>{unit === 'percent' ? percent(value) : Number(value.toFixed(1))}</b>
      </div>)}</div>
    </div>)}
  </figure>
}
