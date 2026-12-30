import { format, money, type Order } from './domain'

export type ScoredOrder = Pick<Order, 'risk' | 'id'>
type Field = {
  key: string
  label: string
  unit: 'days' | 'hours' | 'weekday' | 'boolean' | 'km' | 'BRL' | 'g' | 'items'
}
type History = 'route' | 'destination'
type Month = {
  baseLogOdds: number
  fields: Field[]
  orders: Record<string, { history: History, values: (number | null)[], logOdds: number[] }>
}
export type Factor = Field & { value: number | null, logOdds: number }
export type Explanation = {
  id: string, risk: number, baseLogOdds: number, history: History, factors: Factor[]
}

const months = new Map<string, Promise<Month>>()
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const probability = (logOdds: number) => 1 / (1 + Math.exp(-logOdds))

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Explanation unavailable')
  return response.json()
}

async function fromSnapshot(month: string, order: ScoredOrder): Promise<Explanation> {
  if (!months.has(month)) {
    const path = import.meta.env.BASE_URL + 'explanations/' + month + '.json'
    months.set(month, readJson<Month>(path))
  }
  const { baseLogOdds, fields, orders } = await months.get(month)!
  const row = orders[order.id]
  if (!row || row.values.length !== fields.length || row.logOdds.length !== fields.length) {
    throw new Error('Missing order inputs')
  }
  return {
    id: order.id, risk: order.risk, baseLogOdds, history: row.history,
    factors: fields.map((field, i) => ({ ...field, value: row.values[i], logOdds: row.logOdds[i] })),
  }
}

export async function explain(day: string, order: ScoredOrder) {
  const month = day.slice(0, 7)
  try {
    const report = import.meta.env.MODE === 'service'
      ? await readJson<Explanation>('/api/v1/explanations/' + order.id)
      : await fromSnapshot(month, order)
    const total = report.factors.reduce((sum, factor) => sum + factor.logOdds, report.baseLogOdds)
    if (report.id !== order.id || report.risk !== order.risk || !report.factors.length
        || !Number.isFinite(total) || Math.abs(probability(total) - order.risk) > .000001) {
      throw new Error('Explanation out of sync')
    }
    report.factors.sort((a, b) => Math.abs(b.logOdds) - Math.abs(a.logOdds))
    return report
  } catch (error) {
    months.delete(month)
    throw error
  }
}

export function displayValue({ value, unit }: Factor) {
  if (value === null) return 'Unavailable'
  if (unit === 'weekday') return weekdays[value]
  if (unit === 'boolean') return value ? 'Yes' : 'No'
  if (unit === 'BRL') return money(value, 2)
  if (unit === 'hours') return format(value) + ' h'
  if (unit === 'items') return format(value) + (value === 1 ? ' item' : ' items')
  if (unit === 'days') return format(value) + (Math.abs(value) === 1 ? ' day' : ' days')
  return format(value) + ' ' + unit
}

export function describe(factor: Factor, history: History) {
  const transit = history === 'route'
    ? 'Time from approval to delivery on this route. The model uses the median of up to 100 earlier deliveries.'
    : 'This route had fewer than 12 previous deliveries. The model used the median for the destination state instead.'
  const notes: Record<string, string> = {
    window_days: 'Calendar days between approval and the promised delivery date. The deadline rule ranks shorter windows first.',
    route_duration: transit,
    route_slack: 'Time left until the promised day ends, minus typical transit. A negative buffer means a typical trip would run late.',
    seller_duration: 'Median time from approval to delivery for up to 100 previous orders from this seller. At least five are required.',
    approval_hours: 'Time between purchase and approval. The forecast is made when the order is approved.',
    weekday: 'Day of the week when the order was approved.',
    interstate: 'Whether the seller and the customer are in different states.',
    distance_km: 'Straight-line distance between approximate postal area centres. The actual road distance may be longer.',
    freight: 'Total freight across all items in the order, in Brazilian reais.',
    merchandise: 'Total price of the items, excluding freight. This is separate from the cost of a late delivery.',
    weight_g: 'Combined weight of the items in grams, based on the product catalogue.',
    units: 'Number of items in the order. The whole order takes one dispatch slot.',
  }
  return notes[factor.key] + (factor.value === null ? ' The tree also learns how to score a missing value.' : '')
}
