import { downloadCsv, late, rank, type Policy, type Replay } from './domain'

export type Scenario = {
  basis: 'recorded' | 'forecast'
  daily: string
  cost: string
  loss: string
  prevention: number
}

export const defaults: Scenario = {
  basis: 'recorded', daily: '100', cost: '4', loss: '80', prevention: 50,
}

export function asCents(input: string) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null
  const cents = Math.round(Number(input) * 100)
  return cents <= 9_999_999 ? cents : null
}

export function dailyLimit(capacity: number, daily: number, cost: number) {
  return cost === 0 ? capacity : Math.min(capacity, Math.floor(daily / cost))
}

export function evaluateQueues(days: Replay['days'], limit: number) {
  return (['deadline', 'risk'] as const).map(policy => {
    const orders = Object.values(days).flatMap(batch => rank(batch, policy).slice(0, limit))
    const forecast = orders.reduce((sum, order) => sum + order.risk, 0)
    return { policy, selected: orders.length, recorded: late(orders), forecast: Number(forecast.toFixed(6)) }
  })
}

type Queue = { policy: Policy, selected: number, recorded: number, forecast: number }

export function avoidedLoss(preventable: number, prevention: number) {
  return Math.round(preventable * prevention / 100)
}

export function estimate(queue: Queue, scenario: Scenario, cost: number, loss: number) {
  const spend = queue.selected * cost
  const preventable = queue[scenario.basis] * loss
  const avoided = avoidedLoss(preventable, scenario.prevention)
  const breakEven = spend === 0 ? 0 : spend / preventable
  return { ...queue, spend, preventable, avoided, net: avoided - spend, breakEven }
}

export type Estimate = ReturnType<typeof estimate>

export function exportBudget(results: Estimate[], scenario: Scenario, capacity: number, dates: string[]) {
  downloadCsv('delaydesk-budget-' + scenario.basis + '.csv', [
    ['start', 'end', 'active_days', 'policy', 'basis', 'daily_capacity', 'daily_limit_brl',
      'cost_per_order_brl', 'loss_per_delay_brl', 'prevention_percent', 'orders_selected',
      'recorded_delays', 'forecast_delays', 'spend_brl', 'avoided_loss_brl', 'net_benefit_brl'],
    ...results.map(row => [
      dates[0], dates[dates.length - 1], dates.length, row.policy, scenario.basis, capacity, scenario.daily,
      scenario.cost, scenario.loss, scenario.prevention, row.selected, row.recorded, row.forecast,
      (row.spend / 100).toFixed(2), (row.avoided / 100).toFixed(2), (row.net / 100).toFixed(2),
    ]),
  ])
}
