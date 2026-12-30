import { asCents, defaults, dispatchDays, type Scenario } from './budget'
import type { Replay } from './domain'

export function budgetPath(scenario: Scenario, capacity: number) {
  const values = { ...scenario, capacity }
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) query.set(key, String(value))
  return '#budget?' + query
}

export function requestedBudget(days: Replay['days']) {
  if (!location.hash.startsWith('#budget?')) return undefined
  const query = new URLSearchParams(location.hash.slice(8))
  const period = query.get('period') ?? defaults.period
  if (period !== 'all' && period !== 'july' && period !== 'august') return null
  const available = dispatchDays(days, period)
  const number = (key: string, fallback: number) => {
    const input = query.get(key) ?? String(fallback)
    return /^\d{1,3}$/.test(input) ? Number(input) : NaN
  }
  const capacity = number('capacity', 20)
  const prevention = number('prevention', defaults.prevention)
  const share = number('share', defaults.share)
  const day = query.get('day') ?? (period === 'all' ? defaults.day : Object.keys(available)[0])
  const basis = query.get('basis') ?? defaults.basis
  const daily = query.get('daily') ?? defaults.daily
  const cost = query.get('cost') ?? defaults.cost
  const loss = query.get('loss') ?? defaults.loss
  if (!(capacity >= 1 && capacity <= 50 && prevention <= 100 && share <= 100)
    || !Object.hasOwn(available, day) || (basis !== 'recorded' && basis !== 'forecast')
    || [daily, cost, loss].some(s => s.length > 12 || asCents(s) === null)) return null
  const scenario: Scenario = { basis, daily, cost, loss, share, prevention, period, day }
  return { scenario, capacity }
}
