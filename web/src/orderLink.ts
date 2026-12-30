import type { Policy, Replay } from './domain'

export function orderPath(id: string, policy: Policy, capacity: number) {
  const settings = policy === 'risk' && capacity === 20 ? '' : '/' + policy + '/' + capacity
  return '#order/' + id + settings
}

type Selection = { id: string, day: string, policy: Policy, capacity: number }

export function requestedOrder(data: Replay): Selection | null | undefined {
  if (!location.hash.startsWith('#order/')) return undefined
  const match = /^#order\/([\da-f]{8})(?:\/(risk|deadline)\/([1-9]|[1-4]\d|50))?$/i.exec(location.hash)
  if (!match) return null
  const id = match[1].toUpperCase()
  const day = Object.keys(data.days).find(date => data.days[date].some(item => item.id === id))
  if (!day) return null
  return { id, day, policy: match[2]?.toLowerCase() === 'deadline' ? 'deadline' : 'risk', capacity: Number(match[3] ?? 20) }
}
