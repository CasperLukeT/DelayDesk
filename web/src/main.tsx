import { lazy, StrictMode, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import LoadBoundary from './LoadBoundary'
import './styles.css'
import Story from './Story'

const Workspace = lazy(async () => {
  const url = import.meta.env.MODE === 'service' ? '/api/v1/replay' : './replay.json'
  const [{ default: App }, data] = await Promise.all([
    import('./App'),
    fetch(url).then(response => {
      if (!response.ok) throw new Error('Replay unavailable')
      return response.json()
    }),
  ])
  return { default: () => <App data={data} /> }
})

const atHome = () => ['', '#start', '#summary', '#round/risk', '#round/deadline', '#example', '#method', '#checks']
  .includes(location.hash)

function Site() {
  const [home, setHome] = useState(atHome)
  useEffect(() => {
    const sync = () => setHome(atHome())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return home ? <Story /> :
    <Suspense fallback={<main className="loading" role="status">Opening the dispatch study…</main>}>
      <Workspace />
    </Suspense>
}

createRoot(document.getElementById('root')!).render(<StrictMode><LoadBoundary><Site /></LoadBoundary></StrictMode>)
