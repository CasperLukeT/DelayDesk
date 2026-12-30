import { downloadCsv } from './domain'

export const periods = { all: 'Full replay', july: '1–31 Jul', august: '1–26 Aug' }
export const models = { planner: 'Planner', refit: 'Refit', logistic: 'Logistic' }
export const rules = {
  deadline: 'Earliest deadline', planner: 'Planner · XGBoost', refit: 'Refit · XGBoost',
  logistic: 'Logistic regression', random: 'Random, expected',
}
export type Period = keyof typeof periods
export type Model = keyof typeof models
export type Rule = keyof typeof rules
export const widerRules = ['deadline', 'refit', 'logistic'] as const
type WiderRule = typeof widerRules[number]
export type Queue = Record<Rule | `${WiderRule}Known` | `${WiderRule}Unknown`, number> & {
  capacity: number, slots: number, widerSlots: number, ties: number, low: number, high: number, mean: number
}
type Forecast = {
  auc: number, ap: number, brier: number, forecast: number
  bands: { from: number, orders: number, late: number, forecast: number }[]
}
export type Results = {
  orders: number, late: number, approvals: number, days: number, sameDay: number
  queues: Queue[], models: Record<Model, Forecast>
}
export type AuditReport = {
  periods: Record<Period, Results>
  earlier: ({ month: string, orders: number, late: number } & Record<'slots' | WiderRule, number[]>)[]
  windows: Record<'train' | 'calibration', { original: number, pending: number, observed: number, added: number }>
  reference: { coefficients: Record<'window_days' | 'route_duration' | 'seller_duration', number> }
}

export function currentPeriod(): Period {
  const part = location.hash.split('/')[1]
  return part === 'july' || part === 'august' ? part : 'all'
}

export function exportAudit(period: Period, results: Results) {
  const rows: (string | number)[][] = [[
    'period', 'daily_limit', 'slots', 'orders', 'late', 'rule', 'flagged', 'precision', 'recall',
    'ties_days', 'ties_min', 'ties_mean', 'ties_max', 'wider_orders', 'wider_slots', 'known_late', 'unknown',
  ]]
  for (const queue of results.queues) {
    for (const key of Object.keys(rules) as Rule[]) {
      const flagged = queue[key]
      const wider = key !== 'planner' && key !== 'random'
      rows.push([
        period, queue.capacity, queue.slots, results.orders, results.late, rules[key], flagged,
        flagged / queue.slots, flagged / results.late,
        ...(key === 'deadline' ? [queue.ties, queue.low, queue.mean, queue.high] : ['', '', '', '']),
        ...(wider ? [results.approvals, queue.widerSlots, queue[`${key}Known`], queue[`${key}Unknown`]] : ['', '', '', '']),
      ])
    }
  }
  downloadCsv(`delaydesk-audit-${period}.csv`, rows)
}
