import { useEffect, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Clock3, Github, MapPin, PackageCheck, PackageSearch, Truck } from 'lucide-react'
import { dateLabel, format } from './domain'
import CheckList from './CheckList'
import mark from './mark.svg'
import sunset from './sunset.svg'
import './story.css'

type Counts = { checked: number, late: number, threeDays: number, unknown: number, exampleDay?: string }
type Results = { deadline: Counts, pickup: Counts, model: Counts }
type Comparison = Results & { wider: Results }

declare const __MORNING_REPORT__: {
  orders: number, eligible: number, late: number, days: number, limits: Record<string, Comparison>
  example: { id: string, approved: string, due: string, arrived: string, delay: number }
}
const report = __MORNING_REPORT__
const repo = 'https://github.com/CasperLukeT/DelayDesk'

function ComparisonSlip({ current, limit, choose }: { current: Comparison, limit: number, choose: (n: number) => void }) {
  const gap = current.model.late - current.deadline.late
  return <section className="slip" aria-label="Morning results">
    <div aria-live="polite" aria-atomic="true">
      <h2 className={gap < 0 ? 'behind' : ''}>
        <strong>{Math.abs(gap)} {gap < 0 ? 'fewer' : 'more'}</strong> delays flagged
      </h2>
      <p>{report.late} of {format(report.orders)} real orders arrived late.</p>
      <div className="comparison-bars">
        {(['model', 'deadline'] as const).map(rule =>
          <div className={'morning-bar ' + rule} key={rule}>
            <span>{rule === 'model' ? 'DelayDesk' : 'Earliest deadline first'}</span>
            <b>{current[rule].late} <small>of {report.late}</small></b>
            <div aria-hidden="true"><i style={{ width: 100 * current[rule].late / report.late + '%' }} /></div>
          </div>)}
      </div>
    </div>
    <div className="slip-controls">
      <span>Checks per day</span>
      <div role="group" aria-label="Daily check limit">
        {Object.keys(report.limits).map(key =>
          <button key={key} aria-pressed={limit === +key} onClick={() => choose(+key)}>{key}</button>)}
      </div>
    </div>
  </section>
}

function Example({ current }: { current: Comparison }) {
  const { example } = report
  const alert = current.model.exampleDay!
  const daysLeft = (Date.parse(example.due) - Date.parse(alert)) / 86_400_000
  return <section className="delivery-example" id="example" aria-labelledby="sample-title">
    <div className="story-place"><PackageSearch /> Order #{example.id} <span>·</span> São Paulo</div>
    <h2 id="sample-title">Due {daysLeft === 1 ? 'tomorrow' : 'in ' + daysLeft + ' days'}. <span>No pickup scan.</span></h2>
    <p>On {dateLabel(alert)}, the courier still hadn’t recorded a pickup.
      DelayDesk flagged the order so the team could check with the seller.</p>
    <ol className="parcel-path">
      <li><span><Truck /></span><time>{dateLabel(example.approved)}</time>Order approved</li>
      <li className="flag"><span><PackageSearch /></span><time>{dateLabel(alert)}</time>DelayDesk alert</li>
      <li><span><Clock3 /></span><time>{dateLabel(example.due)}</time>Promised date</li>
      <li className="delayed"><span><PackageCheck /></span><time>{dateLabel(example.arrived)}</time>{example.delay} days late</li>
    </ol>
    <p className="case-note">{current.deadline.exampleDay
      ? 'Sorting by deadline picked this order on ' + dateLabel(current.deadline.exampleDay) + '.'
      : 'Sorting by deadline alone missed this order.'}</p>
  </section>
}

function Method({ current }: { current: Comparison }) {
  const { model, pickup, deadline, wider } = current
  return <section id="method" className="story-method" aria-labelledby="method-title">
    <h2 id="method-title">How did we check?</h2>
    <p>We replayed {report.days} mornings in July and August 2018. Of {format(report.orders)} real orders,
      {' '}{format(report.late)} arrived late. Each method checked {format(model.checked)} orders, once per parcel and
      always before the promised delivery day.</p>
    <p>At 9 am, DelayDesk looked at open orders, pickup scans and past delivery times.
      It flagged <b>{model.threeDays} delays at least three days ahead</b>. Checking the nearest deadlines first flagged
      {' '}{deadline.threeDays} that early.</p>
    <h3>How close can a simple rule get?</h3>
    <p>For orders with the same deadline, check those without a pickup scan first. That found <b>{pickup.late}</b> late
      deliveries, compared with <b>{model.late}</b> for DelayDesk. At 50 daily checks, this simple rule wins.</p>
    <details>
      <summary>What are the limits?</summary>
      <p>We can count warnings, but we don’t know whether contacting the seller would have prevented a delay.
        The main comparison uses completed deliveries. Some orders arrived before their first morning check.</p>
      <p>Including orders without reliable outcomes, DelayDesk flagged {wider.model.late} known delays and
        {' '}{wider.model.unknown} unknowns. The deadline rule flagged {wider.deadline.late} known delays and
        {' '}{wider.deadline.unknown} unknowns.</p>
    </details>
    <a className="method-link" href={repo + '/blob/main/pipeline/mornings.md'}>Data and model <ArrowUpRight /></a>
  </section>
}

export default function Story() {
  const [limit, setLimit] = useState(20)
  const current = report.limits[limit]
  useEffect(() => {
    document.title = 'DelayDesk · Spot delivery delays early'
    const target = document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView()
    else if (location.hash) window.scrollTo(0, 0)
  }, [])

  return <div className="story" id="start">
    <div className="story-screen">
      <header className="story-header">
        <a href="#start" className="story-logo"><img src={mark} width="38" height="38" alt="" />DelayDesk</a>
        <a href="#method">How it works</a>
        <a href={repo} target="_blank" rel="noreferrer" className="story-source" aria-label="Source code on GitHub">
          <Github /><span>GitHub</span><ArrowUpRight /></a>
      </header>
      <main className="story-main" aria-labelledby="story-title">
        <div className="story-intro">
          <div className="story-place"><MapPin />Brazil <span>·</span> July &amp; August 2018</div>
          <h1 id="story-title">Spot delivery <span>delays early.</span></h1>
          <p>A support team can check <b>{limit} orders a day</b>. DelayDesk uses courier updates to find the ones
            most likely to arrive late.</p>
          <a className="story-action" href="#example">See one real order <ArrowDown /></a>
        </div>
        <ComparisonSlip current={current} limit={limit} choose={setLimit} />
      </main>
      <img className="story-sunset" src={sunset} alt="" fetchPriority="high" />
    </div>
    <div className="story-detail">
      <Example current={current} />
      <CheckList key={limit} limit={limit} initialDay={current.model.exampleDay!} />
      <Method current={current} />
      <aside className="study-link">
        <h2>What if you only know the order details?</h2>
        <p>Our first study chose orders for express shipping at checkout, before any courier updates.</p>
        <a href="#planner" onClick={() => window.scrollTo(0, 0)}>Explore the original study <ArrowRight /></a>
      </aside>
    </div>
    <footer className="story-footer">
      <a href={repo}>View the code <ArrowUpRight /></a>
      <span>Data adapted from <a href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce">Olist</a>
        {' '}· <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a></span>
    </footer>
  </div>
}
