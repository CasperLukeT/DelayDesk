import { downloadCsv, type Order, type Replay, type StateCode } from './domain'
import states from './brazil.json'

export type Check = {
  due: number, forecast: number, missed: number, open: number, today: number, review: boolean
}
export type MonitorReport = Record<string, Record<StateCode | 'BR', Check>>
export type View = { date: string, state: StateCode, list: 'overdue' | 'today', origin?: StateCode }
export type FollowUp = Pick<Order, 'id' | 'from' | 'seller' | 'value' | 'risk'> & {
  approved: string, promised: string, daysOverdue: number
}

export const destinations = (Object.keys(states) as StateCode[]).sort((a, b) =>
  states[a].name.localeCompare(states[b].name, 'pt'))

export function monitorPath({ date, state, list, origin }: View) {
  const suffix = origin ? '/' + list + '/' + origin : list === 'today' ? '/today' : ''
  return '#monitor/' + date + '/' + state + suffix
}

export function readView(path: string, report: MonitorReport): View | null {
  const [, date = '2018-08-10', state = 'SP', list = 'overdue', origin, ...extra] = path.split('/')
  if (!Object.hasOwn(report, date) || !Object.hasOwn(states, state) ||
    !Object.hasOwn(report[date], state) || extra.length || (list !== 'today' && list !== 'overdue')
    || (origin !== undefined && !Object.hasOwn(states, origin))) return null
  return { date, state: state as StateCode, list, origin: origin as StateCode | undefined }
}

export function followUp(days: Replay['days'], date: string, state: StateCode) {
  const overdue: FollowUp[] = [], today: FollowUp[] = []
  const morning = Date.parse(date)
  let due = 0, forecast = 0, missed = 0
  for (const [approved, orders] of Object.entries(days)) {
    if (approved >= date) continue
    const age = (morning - Date.parse(approved)) / 86_400_000
    for (const order of orders) {
      if (order.to !== state) continue
      const daysOverdue = age - order.days
      if (daysOverdue < 0 || daysOverdue > 7) continue
      // The replay stores arrival as a signed offset from the promised date.
      const delivered = order.delay < daysOverdue
      if (daysOverdue > 0) {
        due++
        forecast += order.risk
        if (!delivered || order.delay > 0) missed++
      }
      if (delivered) continue
      const { id, from, seller, value, risk } = order
      const promised = new Date(morning - daysOverdue * 86_400_000).toISOString().slice(0, 10)
      const list = daysOverdue > 0 ? overdue : today
      list.push({ id, from, seller, value, risk, approved, promised, daysOverdue })
    }
  }
  for (const rows of [overdue, today]) {
    rows.sort((a, b) => b.daysOverdue - a.daysOverdue || b.risk - a.risk || a.id.localeCompare(b.id))
  }
  return { overdue, today, due, forecast, missed }
}

export function exportFollowUp(view: View, rows: FollowUp[]) {
  const { date, state, list, origin } = view
  const scope = origin ? origin + '-' + state : state
  downloadCsv(`delaydesk-${list}-${scope}-${date}.csv`, [
    ['checked_on', 'order', 'seller', 'origin', 'destination', 'approved_on', 'promised_on',
      'days_overdue_at_check', 'value_brl', 'risk_at_approval'],
    ...rows.map(o => [date, o.id, o.seller, o.from, state, o.approved, o.promised, o.daysOverdue, o.value, o.risk]),
  ])
}

export function exportHistory(report: MonitorReport, view: View) {
  downloadCsv(`delaydesk-monitor-${view.state}-${view.date}.csv`, [
    ['checked_on', 'area', 'due_last_7_days', 'forecast', 'missed', 'still_open', 'open_due_today', 'review'],
    ...Object.keys(report).sort().filter(day => day <= view.date).flatMap(day =>
      [view.state, 'BR' as const].map(area => {
        const c = report[day][area]
        return [day, area, c.due, c.forecast, c.missed, c.open, c.today, Number(c.review)]
      })),
  ])
}
