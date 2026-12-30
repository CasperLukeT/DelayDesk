type Counts = { checked: number, late: number, threeDays: number, unknown: number, exampleDay?: string }
type Results = { deadline: Counts, pickup: Counts, model: Counts }
export type Comparison = Results & { wider: Results, original: Counts }
export type LimitProps = { limit: number, choose: (value: number) => void }

declare const __MORNING_REPORT__: {
  orders: number, eligible: number, late: number, days: number, limits: Record<string, Comparison>
  example: { id: string, approved: string, due: string, arrived: string, delay: number }
}
export const report = __MORNING_REPORT__
export const reportPath = (limit: number) => limit === 20 ? '#report' : '#report/' + limit

export function checksPath(limit: number, example = false) {
  if (example) return '#checks/' + limit + '/example'
  return limit === 20 ? '#checks' : '#checks/' + limit
}

export function requestedLimit() {
  const [view, key] = location.hash.split('/')
  if (view === '#report' || view === '#checks') return Object.hasOwn(report.limits, key) ? Number(key) : 20
}

export function MorningLimit({ limit, choose }: LimitProps) {
  return <div className="slip-controls">
    <span>Checks per day</span>
    <div role="group" aria-label="Daily check limit">
      {Object.keys(report.limits).map(key =>
        <button key={key} aria-pressed={limit === +key} onClick={() => choose(+key)}>{key}</button>)}
    </div>
  </div>
}
