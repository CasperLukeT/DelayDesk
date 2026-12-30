import { loadPlaybook, type Note } from './playbookSearch'

export const topics = {
  august: 'July vs August',
  priority: 'Which rule won?',
  baseline: 'Random selection',
  route: 'São Paulo routes',
  seller: 'Seller performance',
  forecast: 'Forecast accuracy',
  cost: 'Break-even point',
  pilot: 'Testing faster shipping',
  savings: 'Actual savings',
}
export type Topic = keyof typeof topics
export const nextTopics: Record<Topic, Topic[]> = {
  august: ['route', 'priority'],
  priority: ['baseline', 'forecast'],
  baseline: ['priority', 'august'],
  route: ['seller', 'august'],
  seller: ['route', 'priority'],
  forecast: ['cost', 'priority'],
  cost: ['pilot', 'savings'],
  pilot: ['savings', 'cost'],
  savings: ['pilot', 'cost'],
}

export const reasons = {
  no_match: 'No matching playbook notes. Try asking about a dispatch rule, route or cost.',
  unsupported: 'The available notes don’t establish an answer to this question.',
  not_configured: 'The local model is turned off. You can still read the matching notes.',
  busy: 'The local model is finishing another question. Try again in a moment.',
  unavailable: 'The local model is unavailable. Check that Ollama is running and the model is installed.',
  unverified: 'The response did not pass the evidence checks. Review the matching notes instead.',
}

export type Answer = {
  status: 'answered' | 'no_evidence' | 'sources_only'
  reason?: keyof typeof reasons
  points: { text: string, note_id: string, section: 'text' | 'detail' | 'action' }[]
  sources: Note[]
  model?: string
}
export type Example = Answer & { key: Topic, question: string }
type Snapshot = {
  model: string
  examples: (Omit<Example, 'sources'> & { sources: string[] })[]
}

let examples: Promise<Example[]> | undefined

async function loadExamples() {
  const [book, response] = await Promise.all([
    loadPlaybook(), fetch(import.meta.env.BASE_URL + 'briefings.json'),
  ])
  if (!response.ok) throw new Error('Missing questions')
  const snapshot: Snapshot = await response.json()
  return snapshot.examples.map(example => ({
    ...example, model: snapshot.model,
    sources: example.sources.map(id => {
      const note = book.notes.find(item => item.id === id)
      if (!note) throw new Error('Citation unavailable')
      return note
    }),
  }))
}

export function savedAnswers() {
  examples ??= loadExamples().catch(error => {
    examples = undefined
    throw error
  })
  return examples
}

export async function ask(question: string, signal: AbortSignal): Promise<Answer> {
  const response = await fetch('/api/v1/ask', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  if (!response.ok) throw new Error('Assistant unavailable')
  return response.json()
}
