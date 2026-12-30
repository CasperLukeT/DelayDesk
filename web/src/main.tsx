import { lazy, StrictMode, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import LoadBoundary from './LoadBoundary'
import './styles.css'
import Story from './Story'
import { requestedLimit, type LimitProps } from './MorningLimit'

const Workspace = lazy(async () => {
  const url = import.meta.env.MODE === 'service' ? '/api/v1/replay' : './replay.json'
  const [{ default: App }, data] = await Promise.all([
    import('./App'),
    fetch(url).then(response => {
      if (!response.ok) throw new Error('Replay unavailable')
      return response.json()
    }),
  ])
  return { default: (options: LimitProps) => <App data={data} {...options} /> }
})

const atHome = () => ['', '#start', '#summary', '#round/risk', '#round/deadline', '#example', '#method']
  .includes(location.hash) || location.hash.split('/')[0] === '#checks'

function Site() {
  const [home, setHome] = useState(atHome)
  const [limit, choose] = useState(() => requestedLimit() ?? 20)
  useEffect(() => {
    const sync = () => {
      setHome(atHome())
      const requested = requestedLimit()
      if (requested) choose(requested)
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return home ? <Story limit={limit} choose={choose} /> :
    <Suspense fallback={<main className="loading" role="status">Opening results…</main>}>
      <Workspace limit={limit} choose={choose} />
    </Suspense>
}

createRoot(document.getElementById('root')!).render(<StrictMode><LoadBoundary><Site /></LoadBoundary></StrictMode>)
