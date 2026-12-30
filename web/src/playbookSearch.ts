export type Note = {
  id: string
  title: string
  kind: string
  text: string
  detail: string
  action: string
  view: 'planner' | 'performance' | 'segments' | 'budget'
  source: string
  sourceLabel: string
}

export type Index = {
  notes: Note[]
  aliases: Record<string, string>
  ignore: string[]
  weights: Record<string, Record<string, number>>
}

export function reportFor(note: Note) {
  if (note.id === 'DD-13') return { path: '#segments/seller', name: 'sellers' }
  const views = { planner: 'Planner', performance: 'Performance', segments: 'Segments', budget: 'Budget' }
  return { path: '#' + note.view, name: views[note.view] }
}

let cached: Promise<Index> | undefined

export function loadPlaybook() {
  cached ??= fetch(import.meta.env.BASE_URL + 'playbook.json')
    .then(response => {
      if (!response.ok) throw new Error('Playbook unavailable')
      return response.json() as Promise<Index>
    })
    .catch(error => {
      cached = undefined
      throw error
    })
  return cached
}

export function search(index: Index, query: string, limit = 5): Note[] {
  const raw = query.trim()
  if (!raw) return index.notes.slice(0, limit)
  if (/^DD-\d{2}$/i.test(raw)) return index.notes.filter(note => note.id === raw.toUpperCase())

  const folded = raw.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase()
  const tokens = (folded.match(/[a-z0-9]+/g) ?? [])
    .filter(word => word.length > 1 && !index.ignore.includes(word))
    .map(word => Object.hasOwn(index.aliases, word) ? index.aliases[word] : word)
  const words = [...new Set(tokens)]
  const ranked = index.notes.map(note => {
    const hits = words.map(word => index.weights[word]?.[note.id] ?? 0)
    return { note, matched: hits.filter(Boolean).length, score: hits.reduce((a, b) => a + b, 0) }
  }).filter(hit => hit.matched >= Math.min(2, words.length) && hit.score >= .6)
  ranked.sort((a, b) => b.score - a.score)
  return ranked.slice(0, limit).filter(hit => hit.score >= ranked[0].score * .35).map(hit => hit.note)
}
