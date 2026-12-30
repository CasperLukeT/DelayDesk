import states from './brazil.json'

export type StateCode = keyof typeof states
export const periods = { all: 'Full replay', july: '1–31 Jul', august: '1–26 Aug' }
export type Period = keyof typeof periods
export type Policy = 'risk' | 'deadline'
export type Order = {
  id: string
  seller: string
  from: StateCode
  to: StateCode
  category: string
  value: number
  days: number
  km: number | null
  risk: number
  delay: number
}

export type OrderCounts = {
  orders: number
  items: number
  included: number
  includedItems: number
  excluded: Record<string, number>
}

export type Replay = {
  coverage: { source: OrderCounts, replay: OrderCounts }
  metrics: {
    train: number
    calibration: number
    orders: number
    late: number
    auc: number
    ap: number
    brier: number
    predictedRate: number
  }
  days: Record<string, Order[]>
}

export const policies = {
  risk: 'Delay risk',
  deadline: 'Earliest deadline',
}

export const format = (n: number) => n.toLocaleString('en-US')
export const percent = (n: number) => (n * 100).toFixed(1) + '%'
export const money = (amount: number, precision = 0) =>
  'R$ ' + amount.toLocaleString('en-US', { minimumFractionDigits: precision, maximumFractionDigits: precision })

export function dateLabel(iso: string, days = 0, full = false) {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: full ? 'numeric' : undefined, timeZone: 'UTC',
  })
}

export function rank<T extends Pick<Order, 'risk' | 'days' | 'id'>>(orders: T[], policy: Policy) {
  return [...orders].sort((a, b) => {
    const delta = policy === 'risk' ? b.risk - a.risk : a.days - b.days
    return delta || a.id.localeCompare(b.id)
  })
}

export const late = (orders: Order[]) => orders.filter(o => o.delay > 0).length

export function compare(days: Replay['days'], capacity: number) {
  let risk = 0, deadline = 0, random = 0, slots = 0
  const chart = Object.entries(days).map(([day, orders]) => {
    const available = Math.min(capacity, orders.length)
    slots += available
    risk += late(rank(orders, 'risk').slice(0, available))
    deadline += late(rank(orders, 'deadline').slice(0, available))
    random += late(orders) * available / orders.length
    return { day: dateLabel(day), risk, deadline, random: Math.round(random) }
  })
  return { risk, deadline, random: Math.round(random), slots, chart }
}

export function exportQueue(orders: Order[], day: string, revealed: boolean) {
  const rows = [
    ['rank', 'order', 'seller', 'origin', 'destination', 'category', 'value_brl', 'days_to_deadline', 'risk', ...(revealed ? ['days_late'] : [])],
    ...orders.map((order, i) => [
      i + 1, order.id, order.seller, order.from, order.to, order.category, order.value, order.days, order.risk,
      ...(revealed ? [Math.max(0, order.delay)] : []),
    ]),
  ]
  downloadCsv('delaydesk-' + day + '.csv', rows)
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(',')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
