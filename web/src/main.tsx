import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import LoadBoundary from './LoadBoundary'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
const source = document.querySelector<HTMLLinkElement>('#replay-source')!.href

fetch(source)
  .then(response => {
    if (!response.ok) throw new Error('Replay unavailable')
    return response.json()
  })
  .then(data => root.render(<StrictMode><LoadBoundary><App data={data} /></LoadBoundary></StrictMode>))
  .catch(() => root.render(<main className="loading">
    <h1>DelayDesk</h1>
    <p role="alert">Dispatch history couldn’t load. Check your connection and try again.</p>
    <button className="primary" onClick={() => location.reload()}>Retry</button>
  </main>))
