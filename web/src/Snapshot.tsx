import { useEffect, useState, type ReactNode } from 'react'

export default function Snapshot<T>({ file, label, children }: {
  file: string, label: string, children: (data: T) => ReactNode
}) {
  const [data, setData] = useState<T>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch(import.meta.env.BASE_URL + file, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Report unavailable')
        return response.json()
      })
      .then(result => { if (!controller.signal.aborted) setData(result) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [file, attempt])

  if (failed) return <div className="loading" role="alert">Couldn’t load the {label}.
    <button onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Retry</button>
  </div>
  return data ? children(data) : <div className="loading">Loading {label}…</div>
}
