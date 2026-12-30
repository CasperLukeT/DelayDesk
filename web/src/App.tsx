import { lazy, Suspense, useEffect, useState } from 'react'
import {
  ArrowUpRight, ChartNoAxesCombined, CircleHelp, Eye, EyeOff, Github, History, LayoutDashboard,
} from 'lucide-react'
import { DayPicker, Controls, Outcomes } from './Controls'
import { Method } from './Dialog'
import { RouteMap } from './RouteMap'
import Queue from './Queue'
import { rank, type Policy, type Replay } from './domain'

const Performance = lazy(() => import('./Performance'))
const repo = 'https://github.com/CasperLukeT/DelayDesk'

function currentPage() {
  return location.hash === '#performance' ? 'report' : 'planner'
}

export default function App({ data }: { data: Replay }) {
  const [day, setDay] = useState('2018-08-01')
  const [revealed, setRevealed] = useState(false)
  const [capacity, setCapacity] = useState(20)
  const [policy, setPolicy] = useState<Policy>('risk')
  const [page, setPage] = useState(currentPage)
  const [guide, setGuide] = useState(false)
  const dates = Object.keys(data.days)
  const orders = data.days[day]
  const ranked = rank(orders, policy)
  const selected = ranked.slice(0, capacity)
  const other = policy === 'risk' ? 'deadline' : 'risk'
  const apiResult = page === 'planner'
    ? `/api/v1/queue/${day}?policy=${policy}&capacity=${capacity}&reveal=${revealed}`
    : `/api/v1/compare?capacity=${capacity}`

  useEffect(() => {
    const sync = () => setPage(currentPage())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  function navigate(target: 'report' | 'planner') {
    location.hash = target === 'report' ? 'performance' : 'planner'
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
          <button aria-current={page === 'report' ? 'page' : undefined} onClick={() => navigate('report')}>
            <ChartNoAxesCombined size={18} />Performance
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
          alternate={rank(orders, other).slice(0, capacity)} openReport={() => navigate('report')} />}
        <Queue key={day} day={day} ranked={ranked} selected={selected} policy={policy} revealed={revealed} />
      </> : <Suspense fallback={<div className="loading">Comparing dispatch policies…</div>}>
        <Performance data={data} capacity={capacity} setCapacity={setCapacity} goBack={() => navigate('planner')} />
      </Suspense>}
    </main>
    <footer className="shell">
      <span>DelayDesk · Brazil, 2018</span>
      {import.meta.env.MODE === 'service' && <span>
        <a href="/docs" target="_blank" rel="noreferrer">API docs</a>
        {' · '}<a href={apiResult} target="_blank" rel="noreferrer">
          {page === 'planner' ? 'Queue as JSON' : 'Comparison as JSON'}
        </a>
      </span>}
      <span>Data adapted from <a target="_blank" rel="noreferrer" href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce">Olist</a>
        {' '}· <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></span>
    </footer>
    {guide && <Method metrics={data.metrics} close={() => setGuide(false)} />}
  </>
}
