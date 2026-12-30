import { lazy, Suspense, useEffect, useState } from 'react'
import {
  ArrowUpRight, BookOpen, ChartNoAxesCombined, CircleHelp, Eye, EyeOff, Github, LayoutDashboard,
  MessageSquareText, RotateCcw, Wallet,
} from 'lucide-react'
import { DayPicker } from './Controls'
import { reportPath, requestedLimit, type LimitProps } from './MorningLimit'
import FullReport from './FullReport'
import { Dialog, Method } from './Dialog'
import LoadBoundary from './LoadBoundary'
import PageIntro from './PageIntro'
import Planner from './Planner'
import OrderDetails from './OrderDetails'
import { orderPath, requestedOrder } from './orderLink'
import type { Replay } from './domain'
import { plannerPath, requestedPlan, type Plan } from './plannerLink'
import { defaults } from './budget'
import { requestedBudget } from './budgetLink'
import mark from './mark.svg'

const Performance = lazy(() => import('./Performance'))
const Budget = lazy(() => import('./BudgetView'))
const Playbook = lazy(() => import('./Playbook'))
const Assistant = lazy(() => import('./Assistant'))
const repo = 'https://github.com/CasperLukeT/DelayDesk'

const titles = {
  report: 'Full report & analysis',
  planner: 'Dispatch planner', performance: 'Delivery results', segments: 'Delay patterns',
  monitor: 'Forecast monitor', audit: 'Model audit', budget: 'Budget simulator',
  playbook: 'Dispatch playbook', assistant: 'Dispatch assistant',
}
type Page = keyof typeof titles

function currentPage(): Page {
  if (location.hash.split('/')[0] === '#report') return 'report'
  if (location.hash === '#performance' || location.hash === '#performance/overlap') return 'performance'
  if (location.hash.split('/')[0] === '#segments') return 'segments'
  if (location.hash.split('/')[0] === '#monitor') return 'monitor'
  if (location.hash.split('/')[0] === '#audit') return 'audit'
  if (location.hash.split('?')[0] === '#budget') return 'budget'
  if (location.hash.split('/')[0] === '#playbook') return 'playbook'
  if (location.hash.split('/')[0] === '#assistant') return 'assistant'
  return 'planner'
}

export default function App({ data, limit, choose }: { data: Replay } & LimitProps) {
  const [detail, setDetail] = useState(() => requestedOrder(data))
  const [initialBudget] = useState(() => requestedBudget(data.days))
  const [plan, setPlan] = useState<Plan>(() => requestedPlan(data.days) ?? {
    day: detail?.day ?? '2018-08-01', capacity: detail?.capacity ?? initialBudget?.capacity ?? limit,
    policy: detail?.policy ?? 'transit', destination: null,
  })
  const { day, policy, capacity } = plan
  const [revealed, setRevealed] = useState(false)
  const [scenario, setScenario] = useState(initialBudget?.scenario ?? defaults)
  const [page, setPage] = useState<Page>(currentPage)
  const [guide, setGuide] = useState(false)
  const dates = Object.keys(data.days)
  const orders = data.days[day]
  const slots = Math.min(capacity, orders.length)
  const item = detail && orders.find(order => order.id === detail.id)
  const title = item ? 'Order #' + item.id : titles[page]
  useEffect(() => { document.title = 'DelayDesk · ' + title }, [title])

  const apiLinks = {
    report: { label: 'Morning results as JSON', url: '/api/v1/mornings' },
    planner: {
      label: plan.destination ? 'Nationwide queue as JSON' : 'Queue as JSON',
      url: `/api/v1/queue/${day}?policy=${policy}&capacity=${capacity}&reveal=${revealed}`,
    },
    performance: { label: 'Comparison as JSON', url: `/api/v1/compare?capacity=${capacity}` },
    segments: { label: 'Segments as JSON', url: './segments.json' },
    monitor: { label: 'Morning checks as JSON', url: './monitor.json' },
    audit: { label: 'Model audit as JSON', url: './benchmark.json' },
    budget: { label: 'Source data as JSON', url: '/api/v1/replay' },
    playbook: { label: 'Playbook as JSON', url: '/api/v1/playbook' },
    assistant: { label: 'Saved answers as JSON', url: './briefings.json' },
  }

  function setCapacity(capacity: number) {
    setPlan(previous => ({ ...previous, capacity }))
  }

  function changeReportLimit(value: number) {
    choose(value)
    setCapacity(value)
  }

  function updatePlan(changes: Partial<Plan>) {
    const next = { ...plan, ...changes }
    if (next.day !== day) setRevealed(false)
    history.replaceState(null, '', plannerPath(next))
    setPlan(next)
  }

  useEffect(() => {
    const sync = () => {
      const link = requestedOrder(data)
      setPage(currentPage())
      setDetail(link)
      const budget = requestedBudget(data.days)
      if (budget !== undefined) {
        setCapacity(budget?.capacity ?? 20)
        setScenario(budget?.scenario ?? defaults)
      }
      const requested = requestedPlan(data.days)
      if (currentPage() === 'report') {
        setPlan(previous => ({ ...previous, policy: 'transit', capacity: requestedLimit() ?? limit, destination: null }))
        setRevealed(false)
      } else if (requested) {
        setPlan(requested)
        if (!detail) setRevealed(false)
      } else if (link) {
        setPlan(previous => ({
          day: link.day, capacity: link.capacity, policy: link.policy,
          destination: history.state?.fromQueue ? previous.destination : null,
        }))
        setRevealed(false)
      } else if (currentPage() === 'planner') {
        setPlan(previous => ({ ...previous, destination: null }))
      }
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [data, detail, limit])

  function inspectOrder(id: string) {
    history.pushState({ fromQueue: true }, '', orderPath(id, policy, capacity))
    setDetail({ id, day, policy, capacity })
  }

  function closeOrder() {
    if (history.state?.fromQueue) history.back()
    else {
      history.replaceState(null, '', plannerPath(plan))
      setDetail(undefined)
    }
  }

  function navigate(target: Page) {
    const topic = page === 'budget' ? 'cost' : page === 'audit' ? 'forecast' : location.hash === '#segments/seller' ? 'seller'
      : page === 'segments' ? 'route' : 'august'
    location.hash = target === 'assistant' ? 'assistant/' + topic
      : target === 'planner' ? plannerPath(plan) : target
    window.scrollTo(0, 0)
  }

  return <>
    <button className="skip" onClick={() => document.getElementById('workspace')?.focus()}>Skip to workspace</button>
    <header className={page === 'report' ? 'workspace-header report-header' : 'workspace-header'}>
      <div className="shell topbar">
        <button className="brand" onClick={() => { location.hash = 'start' }} title="Back to morning checks">
          <img src={mark} width="36" height="36" alt="" />DelayDesk
        </button>
        {page !== 'report' && <nav aria-label="Workspace">
          <button aria-current={page === 'planner' ? 'page' : undefined} onClick={() => navigate('planner')}>
            <LayoutDashboard size={17} />Planner
          </button>
          <button aria-current={['performance', 'segments', 'monitor', 'audit'].includes(page) ? 'page' : undefined}
            onClick={() => navigate('performance')}>
            <ChartNoAxesCombined size={18} />Results
          </button>
          <button aria-current={page === 'budget' ? 'page' : undefined} onClick={() => navigate('budget')}>
            <Wallet size={17} />Budget
          </button>
          <button aria-current={page === 'playbook' ? 'page' : undefined} onClick={() => navigate('playbook')}>
            <BookOpen size={17} />Playbook
          </button>
          <button aria-current={page === 'assistant' ? 'page' : undefined} onClick={() => navigate('assistant')}>
            <MessageSquareText size={17} />Assistant
          </button>
        </nav>}
        <div className="links">
          <button onClick={() => {
            if (page === 'report') location.hash = 'method'
            else setGuide(true)
          }} aria-label="How it works">
            <CircleHelp size={17} /><span>How it works</span>
          </button>
          <a href={repo} target="_blank" rel="noreferrer" aria-label="Source code on GitHub">
            <Github size={17} />GitHub<ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </header>
    <main id="workspace" className="shell" tabIndex={-1}>
      <span className="visually-hidden" role="status">Viewing {title}</span>
      <div className="study-caption">
        {page === 'report' ? <a href="#start">← Back to overview</a> : <>
          <a href={reportPath(limit)}>← Full report &amp; analysis</a>
          <span>Express shipping · At checkout, before courier updates</span>
        </>}
      </div>
      {page === 'report' ? <FullReport limit={limit} choose={changeReportLimit} days={data.days} /> : page === 'planner' ? <>
        <PageIntro title="Dispatch planner" lead={<>
          <strong>{slots} express {slots === 1 ? 'spot' : 'spots'}</strong> for {orders.length} {orders.length === 1 ? 'order' : 'orders'}.
          {revealed ? ' Switch rules to compare your picks.' : ' Reveal outcomes to compare all three methods.'}
        </>}>
          <div className="page-actions">
            <DayPicker day={day} dates={dates} select={value => updatePlan({ day: value, destination: null })} />
            <button className="primary" aria-expanded={revealed} aria-controls="dispatch-results"
              onClick={() => setRevealed(!revealed)}>
              {revealed ? <EyeOff size={17} /> : <Eye size={17} />}{revealed ? 'Hide outcomes' : 'Reveal outcomes'}
            </button>
          </div>
        </PageIntro>
        {requestedPlan(data.days) === null && <p className="plan-warning" role="alert">
          This link has an unavailable date, rule or destination. <button onClick={() => updatePlan({ destination: null })}>Clear link</button>
        </p>}
        <Planner key={day} plan={plan} update={updatePlan} orders={orders} revealed={revealed}
          inspect={inspectOrder} openReport={() => navigate('performance')} />
        {item && <OrderDetails key={item.id} day={day} item={item} orders={orders} policy={policy}
          capacity={capacity} revealed={revealed} close={closeOrder} />}
        {detail === null && <Dialog title="Order unavailable" close={closeOrder}>
          <p>This link doesn’t match an order in the replay. Close this message to explore the queue.</p>
        </Dialog>}
      </> : <LoadBoundary key={page}>
        <Suspense fallback={<div className="loading" role="status">Opening {titles[page].toLowerCase()}…</div>}>
          {page === 'assistant' ? <Assistant days={data.days} repo={repo} />
            : page === 'playbook' ? <Playbook repo={repo} /> : page === 'budget'
            ? <Budget days={data.days} capacity={capacity} setCapacity={setCapacity}
                scenario={scenario} setScenario={setScenario} />
            : <Performance data={data} capacity={capacity} policy={policy} setCapacity={setCapacity} view={page} navigate={navigate} />}
        </Suspense>
      </LoadBoundary>}
    </main>
    <footer className="shell">
      <a className="restart" href="#start"><RotateCcw size={15} />Back to morning checks</a>
      {import.meta.env.MODE === 'service' && <span>
        <a href="/docs" target="_blank" rel="noreferrer">API docs</a>
        {' · '}<a href={apiLinks[page].url} target="_blank" rel="noreferrer">{apiLinks[page].label}</a>
      </span>}
      <span>Data adapted from <a target="_blank" rel="noreferrer" href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce">Olist</a>
        {' '}· <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></span>
    </footer>
    {guide && <Method data={data} close={() => setGuide(false)} />}
  </>
}
