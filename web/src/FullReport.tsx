import { useLayoutEffect } from 'react'
import { ArrowRight, BarChart3, ChevronRight, ClipboardList, MapPin, MessageSquareText, ScanSearch, Wallet } from 'lucide-react'
import CopyLink from './CopyLink'
import { format, percent } from './domain'
import { MorningLimit, report, reportPath, type LimitProps } from './MorningLimit'
import PageIntro from './PageIntro'
import './full-report.css'

const methods = [
  ['model', 'DelayDesk'],
  ['pickup', 'Deadline + missing pickup'],
  ['deadline', 'Earliest deadline first'],
] as const

const analysis = [
  ['performance', 'Compare shipping strategies', BarChart3],
  ['segments', 'Find routes with the most delays', MapPin],
  ['audit', 'See how the models performed', ScanSearch],
  ['budget', 'Try the shipping budget simulator', Wallet],
  ['assistant/august', 'Ask why the results changed', MessageSquareText],
] as const

export default function FullReport({ limit, choose }: LimitProps) {
  const results = report.limits[limit]
  const { model, pickup, deadline } = results
  const gap = model.late - deadline.late
  const pickupGap = model.late - pickup.late

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    document.getElementById('workspace')?.focus({ preventScroll: true })
  }, [])

  function changeLimit(value: number) {
    history.replaceState(null, '', reportPath(value))
    choose(value)
  }

  return <>
    <PageIntro title="Full report & analysis" className="full-report-intro"
      lead={<><strong>{format(report.orders)} orders</strong> in Brazil · {report.days} mornings in July and August 2018</>}>
      <div className="report-actions">
        <MorningLimit limit={limit} choose={changeLimit} />
        <CopyLink path={reportPath(limit)} label="Full report link" />
      </div>
    </PageIntro>
    <div className="full-report">
      <section className="panel morning-comparison" aria-labelledby="morning-title">
        <h2 id="morning-title">Which checks caught delays early?</h2>
        <p>Each method checked {format(model.checked)} orders. The bars show how many of the {report.late} late
          deliveries it spotted before the promised day.</p>
        <div className="timing-key"><span>At least 3 days early</span><span>1–2 days early</span></div>
        {methods.map(([key, name]) => {
          const { late, threeDays } = results[key]
          return <div key={key} className="notice-row">
            <div><b>{name}</b><span>{late} <small>({percent(late / report.late)})</small></span></div>
            <div className="notice-track" aria-hidden="true">
              <i style={{ width: threeDays / report.late * 100 + '%' }} />
              <i style={{ width: (late - threeDays) / report.late * 100 + '%' }} />
            </div>
            <small>{threeDays} at least 3 days early · {late - threeDays} with 1–2 days to go</small>
          </div>
        })}
        <p className="report-finding" role="status">
          <strong>DelayDesk flagged {Math.abs(gap)} {gap < 0 ? 'fewer' : 'more'} delays than sorting by deadline alone.</strong>
          {' '}When deadlines matched, checking orders without a pickup scan first
          {pickupGap < 0 ? ' widened the gap to ' : ' cut that lead to '}{Math.abs(pickupGap)}.
        </p>
        <a href="#checks">View daily checklists <ArrowRight size={16} /></a>
      </section>
      <section className="panel report-tools" aria-labelledby="tools-title">
        <h2 id="tools-title">Explore the dispatch study</h2>
        <p>Which orders should get faster shipping? These tools use information available at checkout, before courier updates.</p>
        <a className="primary" href="#planner" onClick={() => window.scrollTo(0, 0)}>
          <ClipboardList size={18} />Open dispatch planner <ArrowRight size={17} />
        </a>
        {analysis.map(([view, label, Icon]) =>
          <a key={view} href={'#' + view} onClick={() => window.scrollTo(0, 0)}>
            <Icon size={18} />{label}<ChevronRight size={17} />
          </a>)}
      </section>
    </div>
  </>
}
