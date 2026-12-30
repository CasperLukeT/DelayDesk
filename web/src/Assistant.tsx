import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, BookOpen, CalendarRange, ChartNoAxesCombined, ChevronRight,
  CircleHelp, FileSearch, FlaskConical, Gauge, LoaderCircle, MapPin, MessageSquareText,
  Send, Server, Shuffle, Store, Wallet,
} from 'lucide-react'
import { ask, nextTopics, reasons, savedAnswers, topics, type Answer, type Example, type Topic } from './assistantData'
import type { Replay } from './domain'
import { reportFor } from './playbookSearch'
import PageIntro from './PageIntro'
import AnswerChart from './AnswerChart'
import CopyLink from './CopyLink'
import './assistant.css'

type Props = { days: Replay['days'], repo: string }
type RequestState = { question: string, result?: Answer, failed?: boolean }
const groups: [string, Topic[]][] = [
  ['Dispatch rules', ['august', 'priority', 'baseline']],
  ['Investigations', ['route', 'seller', 'forecast']],
  ['Shipping costs', ['cost', 'pilot', 'savings']],
]
const icons = {
  august: CalendarRange, priority: Gauge, baseline: Shuffle, route: MapPin, seller: Store,
  forecast: ChartNoAxesCombined, cost: Wallet, pilot: FlaskConical, savings: CircleHelp,
}
const readKey = () => location.hash.split('/')[1] || 'august'
const link = (key: Topic) => '#assistant/' + key
const toTop = () => window.scrollTo(0, 0)

function Library({ active }: { active?: string }) {
  return <aside className="panel question-library" aria-label="Saved questions">
    <div className="library-title"><h2>Explore questions</h2><span>{Object.keys(topics).length}</span></div>
    {groups.map(([name, keys]) => <div key={name} className="library-group">
      <h3>{name}</h3>
      {keys.map(key => {
        const Icon = icons[key]
        return <a key={key} href={link(key)} aria-current={key === active ? 'page' : undefined}>
          <Icon size={17} />{topics[key]}<ChevronRight size={15} />
        </a>
      })}
    </div>)}
    <select aria-label="Select a saved question" value={active ?? ''}
      onChange={event => { location.hash = link(event.target.value as Topic) }}>
      <option value="" disabled>Explore saved questions</option>
      {groups.map(([name, keys]) => <optgroup key={name} label={name}>
        {keys.map(key => <option key={key} value={key}>{topics[key]}</option>)}
      </optgroup>)}
    </select>
    <a className="library-notes" href="#playbook" onClick={toTop}><BookOpen size={16} />Browse the playbook<ArrowRight size={15} /></a>
  </aside>
}

function Evidence({ answer, repo }: { answer: Answer, repo: string }) {
  const { sources, points } = answer
  if (answer.status !== 'answered') return <div className="answer-evidence related-notes">
    <strong>{sources.length ? 'Related reading' : 'Find a different topic'}</strong>
    {sources.map(note => <a key={note.id} href={'#playbook/' + note.id} onClick={toTop}>
      <span>{note.id}</span>{note.title}<ChevronRight size={17} />
    </a>)}
    {!sources.length && <a href="#playbook" onClick={toTop}>Search the playbook <ArrowRight size={16} /></a>}
  </div>
  return <div className="answer-evidence">
    {sources.map(note => {
      const sections = new Set(points.filter(point => point.note_id === note.id).map(point => point.section))
      const report = reportFor(note)
      return <section key={note.id} aria-label={'Evidence from ' + note.id}>
        <div className="evidence-heading">
          <strong><FileSearch size={17} />Where this came from</strong>
          <a href={'#playbook/' + note.id} onClick={toTop}><b>{note.id}</b>{note.title}<ArrowRight size={15} /></a>
        </div>
        {[...sections].map(section => <blockquote key={section}>{note[section]}</blockquote>)}
        <div className="evidence-actions">
          <a href={report.path} onClick={toTop}>Open {report.name} <ArrowRight size={15} /></a>
          <a href={repo + '/blob/main/' + note.source} target="_blank" rel="noreferrer">
            {note.sourceLabel} <ArrowUpRight size={15} />
          </a>
        </div>
      </section>
    })}
  </div>
}

function Response({ answer, question, topic, days, repo }: Props & {
  answer: Answer, question: string, topic?: Topic
}) {
  const model = answer.model === 'qwen3:4b-instruct' ? 'Qwen3 4B' : answer.model
  const label = topic ? 'Saved example' : answer.status === 'answered' ? 'Local answer' : 'Local assistant'
  return <article className="panel response-card" aria-labelledby="answer-question">
    <div className="network answer-summary">
      <div className="answer-meta">
        <span><MessageSquareText size={17} />{label}{model && ' · ' + model}</span>
        {topic && <CopyLink key={topic} path={link(topic)} label="Answer link" />}
      </div>
      <h2 id="answer-question">{question}</h2>
      <div aria-live="polite">
        {answer.status === 'answered' ? answer.points.map((point, i) => <p key={i}>{point.text}</p>) : <>
          <strong>{answer.status === 'no_evidence' ? 'Insufficient evidence' : 'Sources only'}</strong>
          <p>{answer.reason && reasons[answer.reason]}{topic === 'savings' && ' The replay includes an example budget and a proposed pilot. Neither measures actual savings.'}</p>
        </>}
      </div>
      {topic && answer.status === 'answered' && <AnswerChart topic={topic} days={days} />}
    </div>
    <Evidence answer={answer} repo={repo} />
  </article>
}

function ResponseStatus({ request, retry }: { request?: RequestState, retry: () => void }) {
  if (!request) return <div className="panel answer-status" role="status">
    <h2>Question unavailable</h2>
    <a href="#assistant/august">View the August comparison</a>
  </div>
  if (request.failed) return <div className="panel answer-status" role="alert">
    <h2>Couldn’t reach the assistant</h2>
    <p>Check the local service and try again. Saved examples are still available.</p>
    <button className="secondary" onClick={retry}>Try again</button>
  </div>
  return <div className="panel answer-status" role="status">
    <h2><LoaderCircle size={19} />Checking the playbook…</h2>
    <p>The first question can take a minute while the local model loads.</p>
  </div>
}

function Workspace({ examples, live, ...props }: Props & { examples: Example[], live: boolean }) {
  const [key, setKey] = useState(readKey)
  const [input, setInput] = useState('')
  const [request, setRequest] = useState<RequestState>()
  const pending = useRef<AbortController | null>(null)
  const example = examples.find(item => item.key === key)
  const active = request ? undefined : example
  const answer = request?.result ?? active
  const question = request?.question ?? active?.question
  const context = request
    ? examples.find(item => item.question === request.question)
      ?? examples.find(item => item.sources[0]?.id === request.result?.sources[0]?.id)
    : example
  const busy = !!request && !request.result && !request.failed

  useEffect(() => {
    function select() {
      pending.current?.abort()
      setKey(readKey())
      setInput('')
      setRequest(undefined)
      toTop()
    }
    window.addEventListener('hashchange', select)
    return () => {
      window.removeEventListener('hashchange', select)
      pending.current?.abort()
    }
  }, [])

  async function submit(question: string) {
    if (!question || busy) return
    const controller = new AbortController()
    pending.current = controller
    window.history.replaceState(null, '', '#assistant')
    setRequest({ question })
    try {
      const result = await ask(question, controller.signal)
      if (!controller.signal.aborted) {
        setRequest({ question, result })
        if (result.status === 'answered') setInput('')
      }
    } catch {
      if (!controller.signal.aborted) setRequest({ question, failed: true })
    }
  }

  return <>
    <PageIntro title="Dispatch assistant" className="assistant-title" lead={live
      ? 'Ask about the deliveries or try a saved question.'
      : 'Pick a question to see the answer and check the numbers behind it.'}>
      <a className="secondary" href={props.repo + '/blob/main/playbook/answers.md'} target="_blank" rel="noreferrer">
        <Server size={16} />{live ? 'How answers work' : 'How to ask your own question'}<ArrowUpRight size={15} />
      </a>
    </PageIntro>
    {live && <form className="panel ask-form" onSubmit={event => { event.preventDefault(); submit(input.trim()) }}>
      <label htmlFor="question">Ask your local model</label>
      <textarea id="question" rows={1} maxLength={240} enterKeyHint="send" placeholder="Ask about delivery delays…"
        value={input} onChange={event => setInput(event.target.value)} readOnly={busy}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }} />
      {busy ? <button key="cancel" className="secondary" type="button" onClick={() => {
        pending.current?.abort()
        setRequest(undefined)
        if (example) window.history.replaceState(null, '', link(example.key))
      }}>Cancel</button> : <button key="ask" className="primary" type="submit" disabled={!input.trim()}>Ask <Send size={15} /></button>}
    </form>}
    <div className="assistant-layout">
      <Library active={active?.key} />
      <div className="response-column">
        {answer && question
          ? <Response question={question} answer={answer} topic={active?.key} {...props} />
          : <ResponseStatus request={request} retry={() => request && submit(request.question)} />}
        {!busy && <section className="next-questions" aria-label="Related questions">
          <h2>Explore next</h2>
          {nextTopics[context?.key ?? 'august'].map(next => <a href={link(next)} key={next}>
            {examples.find(item => item.key === next)?.question}<ArrowRight size={16} />
          </a>)}
        </section>}
      </div>
    </div>
  </>
}

export default function Assistant(props: Props) {
  const [examples, setExamples] = useState<Example[]>()
  const [live, setLive] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    savedAnswers().then(setExamples).catch(() => setFailed(true))
    if (import.meta.env.MODE === 'service') {
      fetch('/healthz').then(response => response.json())
        .then(data => setLive(data.assistant_configured === true)).catch(() => setLive(false))
    }
  }, [attempt])
  if (failed) return <div role="alert" className="loading">Couldn’t open the saved questions.
    <button onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Retry</button>
  </div>
  return examples ? <Workspace examples={examples} live={live} {...props} />
    : <div className="loading">Opening assistant…</div>
}
