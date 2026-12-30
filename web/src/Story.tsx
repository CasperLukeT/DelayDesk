import { useEffect, useRef } from 'react'
import { ArrowRight, ArrowUpRight, Clock3, Github, MapPin, RotateCcw, TrendingUp } from 'lucide-react'
import { compare, format, late, rank, type Order, type Replay } from './domain'
import { plannerPath } from './plannerLink'
import mark from './mark.svg'
import sunset from './sunset.svg'
import './story.css'

const day = '2018-08-01'
const capacity = 20
const choices = [
  { rule: 'deadline', label: 'Due soonest', icon: Clock3 },
  { rule: 'risk', label: 'Most likely to be late', icon: TrendingUp },
] as const

function FirstDay({ orders }: { orders: Order[] }) {
  return <>
    <h1 id="story-title">Which orders <span>ship first?</span></h1>
    <p className="story-lead">You have <b>{orders.length} orders</b> and just <b>{capacity} spots</b> on the express truck.
      <span>Pick a group to see how many actually arrived late.</span></p>
    <div className="story-choices">
      {choices.map(({ rule, label, icon: Icon }) =>
        <a key={rule} className={'story-button pick-' + rule} href={'#round/' + rule}><Icon />{label}</a>)}
    </div>
  </>
}

function DayResult({ orders }: { orders: Order[] }) {
  const groups = choices.map(option => ({ ...option, picks: rank(orders, option.rule).slice(0, capacity) }))
  const chosen = location.hash === '#round/deadline' ? groups[0] : groups[1]
  return <>
    <h1 id="story-title">You spotted <span>{late(chosen.picks)} late orders.</span></h1>
    <p className="story-lead">{late(orders)} orders arrived late that day. Each row shows 20 picks.
      The bright dots are the ones that arrived late.</p>
    <div className="story-scores">
      {groups.map(({ rule, label, picks }) => <div key={rule} className={'story-score pick-' + rule}>
        <div>{label}{chosen.rule === rule && <small>Your pick</small>}</div>
        <div className="story-dots" aria-hidden="true">
          {picks.map(o => <i key={o.id} className={o.delay > 0 ? 'lit' : ''} />)}
        </div>
        <strong>{late(picks)} <span>of {picks.length}</span></strong>
      </div>)}
    </div>
    <div className="story-choices">
      <a className="story-button" href="#summary">See all 55 days <ArrowRight /></a>
      <a className="story-back" href="#start"><RotateCcw />Try again</a>
    </div>
  </>
}

function WholeStory({ data }: { data: Replay }) {
  const results = compare(data.days, capacity)
  const gap = results.deadline - results.risk
  return <>
    <h1 id="story-title">Deadlines <span>won overall.</span></h1>
    <p className="story-lead">Of {format(data.metrics.orders)} orders, {data.metrics.late} arrived late.
      Picking by due date caught <b>{gap} more delays</b> than following the predictions.</p>
    <div className="story-scores">
      {choices.map(({ rule, label }) => <div key={rule} className={'story-score pick-' + rule}>
        <div>{label}</div>
        <div className="story-bar" aria-hidden="true">
          <i className="lit" style={{ width: results[rule] / Math.max(results.risk, results.deadline) * 100 + '%' }} />
        </div>
        <strong>{results[rule]} <span>late</span></strong>
      </div>)}
    </div>
    <div className="story-choices">
      <a className="story-button" href="#planner?day=2018-08-07&policy=deadline">Try 7 August <ArrowRight /></a>
      <a className="story-back" href="#assistant/august">Why did deadlines win? <ArrowRight /></a>
    </div>
  </>
}

type Props = { stage: 'start' | 'round' | 'summary', data: Replay, repo: string }

export default function Story({ stage, data, repo }: Props) {
  const main = useRef<HTMLElement>(null)
  const plan = plannerPath({ day, capacity, policy: location.hash === '#round/deadline' ? 'deadline' : 'risk', destination: null })
  useEffect(() => {
    window.scrollTo(0, 0)
    if (location.hash) main.current?.focus({ preventScroll: true })
  }, [stage])
  return <div className="story">
    <div className={'story-screen story-' + stage}>
      <header className="story-header">
        <a href="#start" className="story-logo"><img src={mark} width="38" height="38" alt="" />DelayDesk</a>
        <a href={repo} target="_blank" rel="noreferrer" className="story-source" aria-label="Source code on GitHub">
          <Github /><span>GitHub</span>
        </a>
        <a href={plan} className="story-skip">Open planner <ArrowRight /></a>
      </header>
      <main className="story-main" key={stage} tabIndex={-1} ref={main} aria-labelledby="story-title">
        <div className="story-place"><MapPin />Brazil <span>·</span>
          {stage === 'summary' ? 'July & August 2018' : '1 August 2018'}</div>
        {stage === 'start' ? <FirstDay orders={data.days[day]} />
          : stage === 'round' ? <DayResult orders={data.days[day]} /> : <WholeStory data={data} />}
      </main>
      <img className="story-sunset" src={sunset} alt="" fetchPriority="high" />
    </div>

    <section className="story-detail" aria-label="About the deliveries">
      <h2>One order. <span>Two different calls.</span></h2>
      <p>A customer in São Paulo was promised delivery the next day. That put the order
        <b> third</b> in line by deadline. A prediction based on past deliveries put it <b>112th</b>.
        It arrived <b>five days late</b>.</p>
      <a className="story-more" href="#order/98A99076/deadline/20" onClick={() => window.scrollTo(0, 0)}>Follow this order <ArrowRight /></a>
      <h2>Could faster shipping <span>have helped?</span></h2>
      <p>These are real orders from a Brazilian marketplace. We know which deliveries ran late.
        We can only estimate what faster shipping might have changed.</p>
      <a className="story-more" href="#budget" onClick={() => window.scrollTo(0, 0)}>See what it would cost <ArrowRight /></a>
    </section>
    <footer className="story-footer">
      <a href="./dispatch-brief.pdf" target="_blank" rel="noreferrer">One-page case study <ArrowUpRight /></a>
      <span>Data adapted from <a href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" target="_blank" rel="noreferrer">Olist</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></span>
    </footer>
  </div>
}
