import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, BookOpen, Check, ChevronRight, ClipboardList, Link2, Search, X,
} from 'lucide-react'
import { loadPlaybook, type Index, type Note } from './playbookSearch'
import { useNoteSearch } from './useNoteSearch'
import './playbook.css'

type Props = { navigate: (view: Note['view']) => void, repo: string }
const suggestions = ['What changed in August?', 'São Paulo', 'Break-even', 'Model inputs']
const questions = ['Did the model stay ahead in the second month?', 'Do cancellations count?', 'Break-even']
const views = { planner: 'Planner', performance: 'Performance', segments: 'Segments', budget: 'Budget' }
const citation = () => location.hash.split('/')[1]?.toUpperCase() ?? ''
const path = (id: string) => '#playbook' + (id ? '/' + id : '')

function Reader({ note, navigate, repo }: Props & { note: Note }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle')
  const link = new URL(path(note.id), location.href).href

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopy('copied')
    } catch {
      setCopy('manual')
    }
  }

  return <article className="panel note-reader" aria-labelledby="note-title">
    <div className="panel-header">
      <span className="note-kind"><b>{note.id}</b>{note.kind}</span>
      <button className="plain" onClick={copyLink}>{copy === 'copied'
        ? <><Check size={15} />Copied</> : <><Link2 size={15} />Copy link</>}</button>
    </div>
    {copy === 'manual' && <input className="note-link" aria-label="Note link" readOnly value={link}
      autoFocus onFocus={event => event.target.select()} />}
    <h2 id="note-title">{note.title}</h2>
    <p>{note.text}</p>
    <p>{note.detail}</p>
    <div className="note-action">
      <ClipboardList size={18} />
      <div><strong>Next step</strong><p>{note.action}</p></div>
    </div>
    <div className="note-links">
      <button className="primary" onClick={() => navigate(note.view)}>Open {views[note.view]} <ArrowRight size={16} /></button>
      <a href={repo + '/blob/main/' + note.source} target="_blank" rel="noreferrer">
        {note.sourceLabel} <ArrowUpRight size={15} />
      </a>
    </div>
  </article>
}

function Handbook({ index, ...props }: Props & { index: Index }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [selected, setSelected] = useState(citation)
  const list = useRef<HTMLDivElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const kinds = [...new Set(index.notes.map(note => note.kind))]
  const search = useNoteSearch(index, query)
  const matches = search.notes.filter(note => !kind || note.kind === kind)
  const active = selected ? matches.find(note => note.id === selected) : matches[0]

  useEffect(() => {
    function onLink() {
      setQuery('')
      setKind('')
      setSelected(citation())
    }
    window.addEventListener('hashchange', onLink)
    return () => window.removeEventListener('hashchange', onLink)
  }, [])

  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!list.current || !current) return
    const { scrollTop, clientHeight } = list.current
    if (current.offsetTop < scrollTop || current.offsetTop + current.offsetHeight > scrollTop + clientHeight) {
      list.current.scrollTop = Math.max(0, current.offsetTop - 60)
    }
  }, [selected])

  function show(id: string) {
    setSelected(id)
    if (location.hash !== path(id)) window.history.replaceState(null, '', path(id))
  }

  function filter(text: string, category = '') {
    setQuery(text)
    setKind(category)
    show('')
    if (list.current) list.current.scrollTop = 0
  }

  function read(id: string) {
    show(id)
    if (window.matchMedia('(max-width: 860px)').matches) {
      requestAnimationFrame(() => reader.current?.scrollIntoView({ block: 'start' }))
    }
  }

  return <>
    <section className="network playbook-search" aria-labelledby="playbook-title">
      <img src="./handbook.svg" width="340" height="210" alt="" />
      <div className="title-line">
        <h1 id="playbook-title">Dispatch playbook</h1>
        <a href={props.repo + '/tree/main/playbook'} target="_blank" rel="noreferrer">
          <BookOpen size={15} />{index.notes.length} notes<ArrowUpRight size={14} />
        </a>
      </div>
      <form role="search" onSubmit={event => { event.preventDefault(); if (active && !search.busy) read(active.id) }}>
        <Search size={20} />
        <input ref={input} aria-label="Search the playbook" placeholder="Search by question, topic or note ID…"
          maxLength={240} value={query} onChange={event => filter(event.target.value, kind)}
          onKeyDown={event => { if (event.key === 'Escape') filter('') }} />
        {query && <button type="button" aria-label="Clear search" onClick={() => { filter(''); input.current?.focus() }}>
          <X size={17} />
        </button>}
      </form>
      <div className="suggested-searches">
        {(search.enabled ? questions : suggestions).map(text =>
          <button key={text} onClick={() => filter(text)}>{text}</button>)}
      </div>
      {search.available && <div className="semantic-mode">
        <button role="switch" aria-checked={search.enabled} onClick={() => {
          if (query.trim()) show('')
          search.toggle()
        }}><i />Search by meaning</button>
        <span role="status">{search.status}</span>
      </div>}
    </section>
    <div className="playbook-layout">
      <section className="panel note-browser" aria-label="Playbook notes">
        <div className="panel-header">
          <strong aria-live="polite">{matches.length} {query.trim()
            ? matches.length === 1 ? 'match' : 'matches'
            : matches.length === 1 ? 'note' : 'notes'}</strong>
          <select className="secondary" aria-label="Filter by note type" value={kind}
            onChange={event => filter(query, event.target.value)}>
            <option value="">All types</option>
            {kinds.map(item => <option key={item}>{item}</option>)}
          </select>
        </div>
        <div ref={list} className="note-list">
          {matches.map(note => <button key={note.id} aria-pressed={active?.id === note.id}
            onClick={() => read(note.id)}>
            <span>{note.id}</span>{note.title}<ChevronRight size={16} />
          </button>)}
        </div>
        <p>{search.enabled ? 'Results combine keywords and meaning.' : 'Keyword search runs in your browser.'}
          {' '}Select a note to see its source.</p>
      </section>
      <div className="reader-wrap" ref={reader}>
        {active ? <Reader key={active.id} note={active} {...props} /> :
          <section className="panel note-empty" role="status">
            <Search size={28} />
            <h2>{search.busy ? 'Searching the playbook…' : selected ? 'This citation is unavailable' : 'No matching notes'}</h2>
            <p>Try a topic such as delivery deadlines, cancellations or seller history.</p>
            <button className="secondary" onClick={() => filter('')}>Browse all notes</button>
          </section>}
      </div>
    </div>
  </>
}

export default function Playbook(props: Props) {
  const [index, setIndex] = useState<Index>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    loadPlaybook().then(setIndex).catch(() => setFailed(true))
  }, [attempt])
  if (failed) return <div role="alert" className="loading">Couldn’t load the playbook.
    <button onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Retry</button>
  </div>
  return index ? <Handbook index={index} {...props} /> : <div className="loading">Opening playbook…</div>
}
