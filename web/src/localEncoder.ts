import { Tokenizer } from '@huggingface/tokenizers'
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import { search, type Index } from './playbookSearch'

type Vectors = {
  minCosine: number
  keywordBonus: number
  vectors: Record<string, number[]>
}

async function asset(path: string) {
  const response = await fetch(import.meta.env.BASE_URL + path)
  if (!response.ok) throw new Error('Missing local search files')
  return response.json()
}

async function encode(text: string, model: InferenceSession, tokenizer: Tokenizer) {
  const { ids } = tokenizer.encode(text)
  const shape = [1, ids.length]
  const output = await model.run({
    input_ids: new Tensor('int64', BigInt64Array.from(ids, BigInt), shape),
    attention_mask: new Tensor('int64', new BigInt64Array(ids.length).fill(1n), shape),
    token_type_ids: new Tensor('int64', new BigInt64Array(ids.length), shape),
  })
  const hidden = output.last_hidden_state
  const dimensions = hidden.dims[2]
  const pooled = new Float64Array(dimensions)
  const tokens = hidden.data as Float32Array
  for (let i = 0; i < tokens.length; i++) pooled[i % dimensions] += tokens[i]
  hidden.dispose()
  const norm = Math.hypot(...pooled)
  return pooled.map(value => value / norm)
}

export async function prepare() {
  env.wasm.numThreads = 1
  const [config, tokenizerData, vectors, model] = await Promise.all([
    asset('encoder/tokenizer_config.json'),
    asset('encoder/tokenizer.json'),
    asset('embeddings.json') as Promise<Vectors>,
    InferenceSession.create(import.meta.env.BASE_URL + 'encoder/model_quantized.onnx', { executionProviders: ['wasm'] }),
  ])
  const tokenizer = new Tokenizer(tokenizerData, config)

  return async (index: Index, question: string) => {
    const query = await encode(question, model, tokenizer)
    const keywords = search(index, question)
    const matches = index.notes.map(note => {
      const vector = vectors.vectors[note.id]
      const cosine = vector.reduce((sum, value, i) => sum + value * query[i], 0)
      const rank = keywords.indexOf(note) + 1
      return { note, cosine, rank, score: cosine + (rank ? vectors.keywordBonus / rank : 0) }
    })
    return matches.filter(hit => hit.rank || hit.cosine >= vectors.minCosine)
      .sort((a, b) => b.score - a.score).slice(0, 5).map(hit => hit.note)
  }
}
