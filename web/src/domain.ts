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

export function inPeriod(date: string, period: Period) {
  return period === 'all' || date.startsWith(period === 'july' ? '2018-07' : '2018-08')
}

export type LateOrder = { date: string, order: Order, riskRank: number, deadlineRank: number }

export function compare(days: Replay['days'], capacity: number) {
  const lateOrders: LateOrder[] = []
  const daily = Object.entries(days).map(([date, orders]) => {
    const available = Math.min(capacity, orders.length)
    const deadlines = new Map(rank(orders, 'deadline').map((order, i) => [order.id, i + 1]))
    const delays = rank(orders, 'risk').flatMap((order, i) => order.delay > 0
      ? [{ date, order, riskRank: i + 1, deadlineRank: deadlines.get(order.id)! }] : [])
    lateOrders.push(...delays)
    return {
      date, day: dateLabel(date), late: delays.length, slots: available,
      risk: delays.filter(row => row.riskRank <= available).length,
      deadline: delays.filter(row => row.deadlineRank <= available).length,
      random: delays.length * available / orders.length,
    }
  })
  let risk = 0, deadline = 0, random = 0, slots = 0, count = 0
  const chart = daily.map(point => {
    risk += point.risk
    deadline += point.deadline
    random += point.random
    slots += point.slots
    count += point.late
    return { date: point.date, day: point.day, risk, deadline, random, slots, late: count }
  })
  return { risk, deadline, random: Math.round(random), slots, chart, daily, lateOrders }
}

export function exportQueue(
  orders: Order[], day: string, revealed: boolean, positions: Map<string, number>, policy: Policy, slots: number,
) {
  const rows = [
    ['rank', 'order', 'seller', 'origin', 'destination', 'category', 'value_brl', 'days_to_deadline', 'risk',
      'approval_date', 'policy', 'selected', ...(revealed ? ['days_late'] : [])],
    ...orders.map(order => [
      positions.get(order.id)!, order.id, order.seller, order.from, order.to, order.category, order.value, order.days, order.risk,
      day, policy, positions.get(order.id)! <= slots ? 1 : 0,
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
