import { downloadCsv, inPeriod, policies, rank, type Order, type Period, type Replay } from './domain'

export type Scenario = {
  basis: 'recorded' | 'forecast'
  daily: string
  cost: string
  loss: string
  share: number
  prevention: number
  period: Period
  day: string
}

export const defaults: Scenario = {
  basis: 'recorded', daily: '100', cost: '4', loss: '80', share: 0, prevention: 50, period: 'all', day: '2018-08-01',
}

export function dispatchDays(days: Replay['days'], period: Period) {
  if (period === 'all') return days
  return Object.fromEntries(Object.entries(days).filter(([date]) => inPeriod(date, period)))
}

export const rules = { ...policies, value: 'Expected value' }
export type Rule = keyof typeof rules

export function asCents(input: string) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null
  const cents = Math.round(Number(input) * 100)
  return cents <= 9_999_999 ? cents : null
}

export function dailyLimit(capacity: number, daily: number, cost: number) {
  return cost === 0 ? capacity : Math.min(capacity, Math.floor(daily / cost))
}

export type Terms = { capacity: number, daily: number, cost: number, loss: number, prevention: number }

export function terms({ daily, cost, loss, prevention }: Scenario, capacity: number): Terms | null {
  const budget = asCents(daily)
  const price = asCents(cost)
  const fixed = asCents(loss)
  if (budget === null || price === null || fixed === null) return null
  return { capacity, daily: budget, cost: price, loss: fixed, prevention }
}

// Keep the six risk decimals and both percentage inputs exact until rounding the total.
const riskScale = 1_000_000n
const lossScale = 100n
const netScale = riskScale * lossScale * 100n

type Approval = Pick<Order, 'id' | 'days' | 'from' | 'to' | 'risk' | 'transit' | 'value'>

function price({ id, days, from, to, risk, transit, value }: Approval, fixed: number, share: number) {
  const riskUnits = BigInt(Math.round(risk * Number(riskScale)))
  const lossUnits = BigInt(fixed) * lossScale + BigInt(Math.round(value * 100)) * BigInt(share)
  return { id, days, from, to, risk, transit, value, riskUnits, lossUnits, weightedLoss: riskUnits * lossUnits }
}
export type PricedOrder = ReturnType<typeof price>

export function priceDays(days: Record<string, Approval[]>, fixed: number, share: number) {
  return Object.fromEntries(Object.entries(days).map(([date, batch]) => {
    const orders = batch.map(item => price(item, fixed, share))
    const value = [...orders].sort((a, b) => Number(b.weightedLoss - a.weightedLoss) || a.id.localeCompare(b.id))
    return [date, { transit: rank(orders, 'transit'), deadline: rank(orders, 'deadline'), risk: rank(orders, 'risk'), value }]
  }))
}

export function expectedNet(order: PricedOrder, terms: Terms) {
  return order.weightedLoss * BigInt(terms.prevention) - BigInt(terms.cost) * netScale
}

export const netCents = (net: bigint) => Number(net) / Number(netScale)
export const lossCents = (item: PricedOrder) => Number(item.lossUnits) / Number(lossScale)

export function decision(order: PricedOrder, index: number, terms: Terms) {
  if (expectedNet(order, terms) <= 0n) return 'No gain'
  const slots = dailyLimit(terms.capacity, terms.daily, terms.cost)
  if (index >= slots) return slots === terms.capacity ? 'Capacity' : 'Budget'
  return 'Fast-track'
}

export function valuePicks(orders: PricedOrder[], terms: Terms) {
  const slots = dailyLimit(terms.capacity, terms.daily, terms.cost)
  return orders.slice(0, slots).filter(order => expectedNet(order, terms) > 0n)
}

export function avoidedLoss(exposure: bigint, prevention: number) {
  return Number((exposure * BigInt(prevention) + netScale / 2n) / netScale)
}

export function lateIds(days: Replay['days']) {
  return new Set(Object.values(days).flat().filter(order => order.delay > 0).map(order => order.id))
}

function estimate(policy: Rule, orders: PricedOrder[], terms: Terms, basis: Scenario['basis'], late: ReadonlySet<string>) {
  const selected = orders.length
  const spend = selected * terms.cost
  const recorded = orders.filter(order => late.has(order.id))
  const forecast = Number(orders.reduce((sum, o) => sum + o.riskUnits, 0n)) / Number(riskScale)
  const exposure = basis === 'forecast'
    ? orders.reduce((sum, o) => sum + o.weightedLoss, 0n)
    : recorded.reduce((sum, o) => sum + riskScale * o.lossUnits, 0n)
  const avoided = avoidedLoss(exposure, terms.prevention)
  const breakEven = spend === 0 ? 0 : Number(BigInt(spend) * riskScale * lossScale) / Number(exposure)
  return { policy, selected, recorded: recorded.length, forecast, exposure, spend, avoided, net: avoided - spend, breakEven }
}
export type Estimate = ReturnType<typeof estimate>

export function compareBudget(
  days: ReturnType<typeof priceDays>, terms: Terms, basis: Scenario['basis'], late: ReadonlySet<string>,
) {
  const limit = dailyLimit(terms.capacity, terms.daily, terms.cost)
  const batches = Object.values(days)
  const transit = batches.flatMap(day => day.transit.slice(0, limit))
  const deadline = batches.flatMap(day => day.deadline.slice(0, limit))
  const risk = batches.flatMap(day => day.risk.slice(0, limit))
  const value = batches.flatMap(day => valuePicks(day.value, terms))
  const previous = new Set(risk.map(o => o.id))
  const added = value.filter(o => !previous.has(o.id)).length
  const results = [
    estimate('transit', transit, terms, basis, late),
    estimate('deadline', deadline, terms, basis, late),
    estimate('risk', risk, terms, basis, late),
    estimate('value', value, terms, basis, late),
  ]
  return { results, limit, added, skipped: risk.length - value.length }
}

export function baselineQueues(days: Replay['days'], capacity: number) {
  const inputs = terms(defaults, capacity)!
  const priced = priceDays(days, inputs.loss, defaults.share)
  return compareBudget(priced, inputs, defaults.basis, lateIds(days)).results.filter(row => row.policy !== 'value')
}

export function exportBudget(results: Estimate[], scenario: Scenario, capacity: number, dates: string[]) {
  const suffix = scenario.period === 'all' ? '' : '-' + scenario.period
  downloadCsv('delaydesk-budget-' + scenario.basis + suffix + '.csv', [
    ['start', 'end', 'active_days', 'policy', 'basis', 'daily_capacity', 'daily_limit_brl',
      'cost_per_order_brl', 'fixed_loss_brl', 'order_value_percent', 'prevention_percent', 'orders_selected',
      'recorded_delays', 'forecast_delays', 'spend_brl', 'avoided_loss_brl', 'net_benefit_brl'],
    ...results.map(row => [
      dates[0], dates[dates.length - 1], dates.length, row.policy, scenario.basis, capacity, scenario.daily,
      scenario.cost, scenario.loss, scenario.share, scenario.prevention, row.selected, row.recorded, row.forecast,
      (row.spend / 100).toFixed(2), (row.avoided / 100).toFixed(2), (row.net / 100).toFixed(2),
    ]),
  ])
}

function exactBRL(net: bigint) {
  const digits = (net < 0n ? -net : net).toString().padStart(13, '0')
  return (net < 0n ? '-' : '') + digits.slice(0, -12) + '.' + digits.slice(-12)
}

export function exportDecisions(orders: PricedOrder[], scenario: Scenario, terms: Terms) {
  downloadCsv('delaydesk-decisions-' + scenario.day + '.csv', [
    ['day', 'rank', 'order', 'origin', 'destination', 'order_value_brl', 'risk', 'daily_capacity',
      'daily_limit_brl', 'cost_per_order_brl', 'fixed_loss_brl', 'order_value_percent', 'prevention_percent',
      'loss_if_late_brl', 'expected_net_brl', 'decision'],
    ...orders.map((order, i) => [
      scenario.day, i + 1, order.id, order.from, order.to, order.value, order.risk, terms.capacity,
      scenario.daily, scenario.cost, scenario.loss, scenario.share, terms.prevention,
      (lossCents(order) / 100).toFixed(4), exactBRL(expectedNet(order, terms)),
      decision(order, i, terms),
    ]),
  ])
}
