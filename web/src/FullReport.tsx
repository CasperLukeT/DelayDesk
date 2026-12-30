import { useLayoutEffect, useMemo, useState } from 'react'
import { Activity, ArrowRight, BarChart3, BookOpen, ChevronRight, ClipboardList, MapPin, MessageSquareText, PackageSearch, ScanSearch, Wallet } from 'lucide-react'
import CopyLink from './CopyLink'
import { Dialog } from './Dialog'
import { compare, format, percent, type Replay } from './domain'
import { checksPath, MorningLimit, report, reportPath, type LimitProps } from './MorningLimit'
import PageIntro from './PageIntro'
import { Example } from './Story'
import './full-report.css'

const methods = [
  ['model', 'DelayDesk'],
  ['pickup', 'Deadline + pickup check'],
  ['deadline', 'Earliest deadline first'],
] as const

const analysis = [
  ['performance', 'Compare all shipping methods', BarChart3],
  ['segments', 'Which routes had the most delays?', MapPin],
  ['budget', 'Would faster shipping pay off?', Wallet],
  ['audit', 'Check the model results', ScanSearch],
  ['assistant/august', 'What changed in August?', MessageSquareText],
] as const

const toTop = () => window.scrollTo(0, 0)

export default function FullReport({ limit, choose, days }: LimitProps & { days: Replay['days'] }) {
  const [example, showExample] = useState(false)
  const { model, pickup, deadline, original } = report.limits[limit]
  const shipping = useMemo(() => compare(days, limit), [days, limit])
  const gap = model.late - deadline.late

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
      lead={<><strong>{format(report.orders)} orders · {report.late} late deliveries</strong> in Brazil, July and August 2018</>}>
      <div className="report-actions">
        <MorningLimit limit={limit} choose={changeLimit} />
        <CopyLink key={limit} path={reportPath(limit)} label="Full report link" />
      </div>
    </PageIntro>
    <div className="full-report">
      <section className="panel morning-comparison" aria-labelledby="morning-title">
        <div className="report-kicker"><PackageSearch size={17} /> Morning checks · 9 am</div>
        <h2 id="morning-title">Which orders need help?</h2>
        <p className="report-finding" role="status">With {limit} checks a day, DelayDesk spotted
          {' '}<strong>{Math.abs(gap)} {gap < 0 ? 'fewer' : 'more'} delays</strong> than checking the nearest deadlines first.</p>
        <div className="notice-chart">
          {methods.map(([key, name]) => {
            const { late } = report.limits[limit][key]
            return <div key={key} className={'notice-row notice-' + key}>
              <div><b>{name}</b><span>{late} <small>of {report.late}</small></span></div>
              <div className="notice-track" aria-hidden="true"><i style={{ width: percent(late / report.late) }} /></div>
            </div>
          })}
        </div>
        <div className="report-next">
          <button className="primary" onClick={() => showExample(true)}>Follow one real order <ArrowRight size={17} /></button>
          <a href={checksPath(limit)}>View daily checklists <ChevronRight size={16} /></a>
        </div>
        <a className="jump-shipping" href="#planner" onClick={toTop}>Try the shipping planner <ArrowRight size={16} /></a>
        <details className="report-details">
          <summary>How early were the warnings?</summary>
          <p>Each method checked {format(model.checked)} different parcels over {report.days} mornings. DelayDesk caught
            {' '}{model.threeDays} delays at least three days early. The deadline rule caught {deadline.threeDays} that early.</p>
          <p>When deadlines matched, checking parcels without a pickup scan first reduced the difference to
            {' '}{model.late - pickup.late} delays. That rule caught {pickup.threeDays} at least three days ahead.</p>
          <p>Our first model caught {original.late} delays, including {original.threeDays} at least three days ahead.
            The new ranking gives more weight to urgent orders. A warning does not prove a call would prevent a delay.</p>
          <a href="#method">How we ran the comparison <ArrowRight size={15} /></a>
        </details>
      </section>
      <section className="panel report-tools" aria-labelledby="tools-title">
        <div className="report-kicker"><ClipboardList size={17} /> Express shipping · At checkout</div>
        <h2 id="tools-title">Who gets faster shipping?</h2>
        <p>Before any courier updates, the team can upgrade {limit} orders a day. Travel time flagged
          {' '}<strong>{shipping.transit} late orders</strong> by comparing trip length with time left. Earliest deadline flagged <strong>{shipping.deadline}</strong>.</p>
        <a className="secondary" href="#planner" onClick={toTop}>
          Open dispatch planner <ArrowRight size={17} />
        </a>
        {analysis.map(([view, label, Icon]) =>
          <a key={view} href={'#' + view} onClick={toTop}>
            <Icon size={17} />{label}<ChevronRight size={16} />
          </a>)}
        <div className="report-reference">
          <a href="#monitor" onClick={toTop}><Activity size={16} />Monitor</a>
          <a href="#playbook" onClick={toTop}><BookOpen size={16} />Playbook</a>
        </div>
      </section>
    </div>
    {example && <Dialog title="From checkout to delivery" close={() => showExample(false)} className="parcel-dialog">
      <Example current={report.limits[limit]} />
      <a className="primary" href={checksPath(limit, true)}>Find it on the daily list <ArrowRight size={16} /></a>
    </Dialog>}
  </>
}
