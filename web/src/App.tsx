import { lazy, Suspense, useEffect, useState } from 'react'
import {
  ArrowUpRight, BookOpen, ChartNoAxesCombined, CircleHelp, Eye, EyeOff, Github, History, LayoutDashboard,
  MessageSquareText, Wallet,
} from 'lucide-react'
import { DayPicker, Controls, Outcomes } from './Controls'
import { Method } from './Dialog'
import { RouteMap } from './RouteMap'
import Queue from './Queue'
import { rank, type Policy, type Replay } from './domain'
import { defaults } from './budget'

const Performance = lazy(() => import('./Performance'))
const Budget = lazy(() => import('./BudgetView'))
const Playbook = lazy(() => import('./Playbook'))
const Assistant = lazy(() => import('./Assistant'))
const repo = 'https://github.com/CasperLukeT/DelayDesk'

type Page = 'planner' | 'performance' | 'segments' | 'audit' | 'budget' | 'playbook' | 'assistant'

function currentPage(): Page {
  if (location.hash === '#performance') return 'performance'
  if (location.hash.split('/')[0] === '#segments') return 'segments'
  if (location.hash.split('/')[0] === '#audit') return 'audit'
  if (location.hash === '#budget') return 'budget'
  if (location.hash.split('/')[0] === '#playbook') return 'playbook'
  if (location.hash.split('/')[0] === '#assistant') return 'assistant'
  return 'planner'
}

export default function App({ data }: { data: Replay }) {
  const [day, setDay] = useState('2018-08-01')
  const [revealed, setRevealed] = useState(false)
  const [capacity, setCapacity] = useState(20)
  const [policy, setPolicy] = useState<Policy>('risk')
  const [scenario, setScenario] = useState(defaults)
  const [page, setPage] = useState<Page>(currentPage)
  const [guide, setGuide] = useState(false)
  const dates = Object.keys(data.days)
  const orders = data.days[day]
  const ranked = rank(orders, policy)
  const selected = ranked.slice(0, capacity)
  const other = policy === 'risk' ? 'deadline' : 'risk'
  const apiLinks = {
    planner: { label: 'Queue as JSON', url: `/api/v1/queue/${day}?policy=${policy}&capacity=${capacity}&reveal=${revealed}` },
    performance: { label: 'Comparison as JSON', url: `/api/v1/compare?capacity=${capacity}` },
    segments: { label: 'Segments as JSON', url: './segments.json' },
    audit: { label: 'Model audit as JSON', url: './benchmark.json' },
    budget: { label: 'Source data as JSON', url: '/api/v1/replay' },
    playbook: { label: 'Playbook as JSON', url: '/api/v1/playbook' },
    assistant: { label: 'Saved answers as JSON', url: './briefings.json' },
  }

  useEffect(() => {
    const sync = () => setPage(currentPage())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  function navigate(target: Page) {
    const topic = page === 'budget' ? 'cost' : page === 'audit' ? 'forecast' : location.hash === '#segments/seller' ? 'seller'
      : page === 'segments' ? 'route' : 'august'
    location.hash = target === 'assistant' ? 'assistant/' + topic : target
    window.scrollTo(0, 0)
  }

  return <>
    <header>
      <div className="shell topbar">
        <button className="brand" onClick={() => navigate('planner')}>
          <img src="./mark.svg" width="36" height="36" alt="" />DelayDesk
        </button>
        <nav aria-label="Workspace">
          <button aria-current={page === 'planner' ? 'page' : undefined} onClick={() => navigate('planner')}>
            <LayoutDashboard size={17} />Planner
          </button>
          <button aria-current={['performance', 'segments', 'audit'].includes(page) ? 'page' : undefined}
            onClick={() => navigate('performance')}>
            <ChartNoAxesCombined size={18} />Performance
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
        </nav>
        <div className="links">
          <button onClick={() => setGuide(true)} aria-label="How it works">
            <CircleHelp size={17} /><span>How it works</span>
          </button>
          <a href={repo} target="_blank" rel="noreferrer" aria-label="Source code on GitHub">
            <Github size={17} />GitHub<ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </header>
    <main className="shell">
      {page === 'planner' ? <>
        <div className="page-title">
          <div>
            <div className="title-line">
              <h1>Dispatch planner</h1>
              <span className="badge"><History size={13} />Historical replay</span>
            </div>
            <p>Choose which orders to fast-track, then see which ones arrived late.</p>
          </div>
          <div className="page-actions">
            <DayPicker day={day} dates={dates} select={value => { setDay(value); setRevealed(false) }} />
            <button className="primary" aria-pressed={revealed} onClick={() => setRevealed(!revealed)}>
              {revealed ? <EyeOff size={17} /> : <Eye size={17} />}{revealed ? 'Hide outcomes' : 'Reveal outcomes'}
            </button>
          </div>
        </div>
        <div className="planner-grid">
          <RouteMap orders={selected} total={orders.length} revealed={revealed} />
          <Controls capacity={capacity} setCapacity={setCapacity} policy={policy} setPolicy={setPolicy}
            available={orders.length} />
        </div>
        {revealed && <Outcomes orders={orders} selected={selected} other={other}
          alternate={rank(orders, other).slice(0, capacity)} openReport={() => navigate('performance')} />}
        <Queue key={day} day={day} ranked={ranked} selected={selected} policy={policy} revealed={revealed} />
      </> : <Suspense fallback={<div className="loading">Opening workspace…</div>}>
        {page === 'assistant' ? <Assistant days={data.days} repo={repo} />
          : page === 'playbook' ? <Playbook repo={repo} /> : page === 'budget'
          ? <Budget days={data.days} capacity={capacity} setCapacity={setCapacity}
              scenario={scenario} setScenario={setScenario} />
          : <Performance data={data} capacity={capacity} setCapacity={setCapacity} view={page} navigate={navigate} />}
      </Suspense>}
    </main>
    <footer className="shell">
      <span>DelayDesk · Brazil, 2018</span>
      {import.meta.env.MODE === 'service' && <span>
        <a href="/docs" target="_blank" rel="noreferrer">API docs</a>
        {' · '}<a href={apiLinks[page].url} target="_blank" rel="noreferrer">{apiLinks[page].label}</a>
      </span>}
      <span>Data adapted from <a target="_blank" rel="noreferrer" href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce">Olist</a>
        {' '}· <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></span>
    </footer>
    {guide && <Method metrics={data.metrics} close={() => setGuide(false)} />}
  </>
}
