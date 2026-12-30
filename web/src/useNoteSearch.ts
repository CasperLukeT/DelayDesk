import { useEffect, useState } from 'react'
import { search, type Index, type Note } from './playbookSearch'

type Backend = 'browser' | 'pgvector' | 'memory' | 'keyword'
type Matcher = (index: Index, question: string) => Promise<Note[]>

let local: Promise<Matcher> | undefined

function browserSearch() {
  local ??= import('./localEncoder').then(module => module.prepare()).catch(error => {
    local = undefined
    throw error
  })
  return local
}

async function serverSearch(question: string, signal: AbortSignal) {
  const response = await fetch('/api/v1/retrieve', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, limit: 5 }),
  })
  if (!response.ok) throw new Error('Search unavailable')
  const result = await response.json()
  return result.matches.map((hit: { note: Note }) => hit.note) as Note[]
}

export function useNoteSearch(index: Index, query: string) {
  const [backend, setBackend] = useState<Backend>(import.meta.env.MODE === 'service' ? 'keyword' : 'browser')
  const [enabled, setEnabled] = useState(false)
  const [failed, setFailed] = useState(false)
  const [results, setResults] = useState<{ text: string, notes: Note[] }>()
  const text = query.trim()
  const byId = /^DD-\d{2}$/i.test(text)

  useEffect(() => {
    if (import.meta.env.MODE !== 'service') return
    fetch('/healthz').then(response => response.json())
      .then(health => setBackend(health.retrieval)).catch(() => setBackend('keyword'))
  }, [])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    async function retrieve() {
      const match = import.meta.env.MODE !== 'service' ? await browserSearch() : null
      if (signal.aborted) return
      const notes = !text || byId ? search(index, text, index.notes.length)
        : match ? await match(index, text) : await serverSearch(text, signal)
      if (!signal.aborted) setResults({ text, notes })
    }
    const timer = window.setTimeout(() => {
      retrieve().catch(error => {
        if (signal.aborted) return
        console.warn('Semantic search unavailable', error)
        setFailed(true)
        setEnabled(false)
      })
    }, text ? 220 : 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [enabled, backend, index, text, byId])

  const ready = enabled && results?.text === text
  const notes = ready ? results.notes : search(index, text, index.notes.length)
  const status = failed ? 'Unavailable. Using keywords.'
    : !enabled ? backend === 'browser' ? '36 MB on first use. Runs on this device.' : 'Use the local search service.'
    : !ready ? 'Preparing matches…'
    : backend === 'browser' ? 'MiniLM on this device' : backend === 'pgvector' ? 'MiniLM + pgvector' : 'Local MiniLM'

  function toggle() {
    setFailed(false)
    setResults(undefined)
    setEnabled(!enabled)
  }

  return { notes, status, enabled, toggle, available: backend !== 'keyword', busy: enabled && !ready }
}
