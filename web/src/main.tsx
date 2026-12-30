import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
root.render(<div className="loading">Loading dispatch history…</div>)

fetch(import.meta.env.BASE_URL + 'replay.json')
  .then(response => {
    if (!response.ok) throw new Error('Replay unavailable')
    return response.json()
  })
  .then(data => root.render(<StrictMode><App data={data} /></StrictMode>))
  .catch(() => root.render(<div className="loading" role="alert">
    Dispatch history could not be loaded. <button onClick={() => location.reload()}>Retry</button>
  </div>))
