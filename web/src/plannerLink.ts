import type { Policy, Replay, StateCode } from './domain'

export type Plan = { day: string, policy: Policy, capacity: number, destination: StateCode | null }
const firstDay = '2018-08-01'

export function plannerPath({ day, policy, capacity, destination }: Plan) {
  const params = new URLSearchParams()
  if (destination) params.set('to', destination)
  if (!destination || day !== firstDay) params.set('day', day)
  if (policy !== 'transit') params.set('policy', policy)
  if (capacity !== 20) params.set('capacity', String(capacity))
  return '#planner' + (params.size ? '?' + params : '')
}

export function requestedPlan(days: Replay['days']): Plan | null | undefined {
  if (!location.hash.startsWith('#planner?')) return undefined
  const params = new URLSearchParams(location.hash.slice(9))
  const day = params.get('day') ?? firstDay
  const policy = params.get('policy') ?? 'transit'
  const slots = params.get('capacity') ?? '20'
  if (!Object.hasOwn(days, day) || (policy !== 'risk' && policy !== 'deadline' && policy !== 'transit')
    || !/^([1-9]|[1-4]\d|50)$/.test(slots)) return null

  const code = params.get('to')?.toUpperCase()
  const destination = days[day].find(o => o.to === code)?.to ?? null
  if (params.has('to') && !destination) return null
  return { day, policy, capacity: Number(slots), destination }
}
