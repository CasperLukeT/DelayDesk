import { downloadCsv, type Order, type Replay, type StateCode } from './domain'
import states from './brazil.json'

export type Dimension = 'destination' | 'category' | 'seller'
export type Counts = { orders: number, late: number }
export type Segment = Counts & {
  key: string
  forecast: number
  daysLate: number
  july: Counts
  august: Counts
}
export type SegmentReport = {
  minimum: number
  groups: Record<Dimension, { count: number, rows: Segment[] }>
}

export const dimensions = { destination: 'Destination', category: 'Category', seller: 'Seller' }
export const rate = (row: Counts) => row.orders ? row.late / row.orders : 0

export function groupName(dimension: Dimension, key: string) {
  if (dimension === 'destination') return states[key as StateCode].name
  return dimension === 'seller' ? '#' + key : key
}

type LateOrder = { day: string, order: Order }

export function investigate(days: Replay['days'], dimension: Dimension, key: string, minimum: number) {
  const matchBy = dimension === 'destination' ? 'to' : dimension
  const groupBy = dimension === 'destination' ? 'from' : 'to'
  const byState = new Map<StateCode, Counts>()
  const late: LateOrder[] = []
  let orders = 0

  for (const [day, batch] of Object.entries(days)) {
    for (const order of batch) {
      if (order[matchBy] !== key) continue
      orders++
      const code = order[groupBy]
      const counts = byState.get(code) ?? { orders: 0, late: 0 }
      counts.orders++
      if (order.delay > 0) {
        counts.late++
        late.push({ day, order })
      }
      byState.set(code, counts)
    }
  }

  const [focus] = [...byState.entries()]
    .filter(([, counts]) => counts.orders >= minimum && counts.late > 0)
    .sort(([a, x], [b, y]) => y.late - x.late || y.orders - x.orders || a.localeCompare(b))
  return { orders, late, focus }
}

export function exportLateOrders(rows: LateOrder[], dimension: Dimension, key: string) {
  const slug = key.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  downloadCsv(`delaydesk-${dimension}-${slug}-late.csv`, [
    ['approved_on', 'order', 'seller', 'origin', 'destination', 'category', 'days_to_promise', 'delay_risk', 'days_late'],
    ...rows.map(({ day, order: o }) => [day, o.id, o.seller, o.from, o.to, o.category, o.days, o.risk, o.delay]),
  ])
}
