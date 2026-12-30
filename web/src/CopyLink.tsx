import { useState } from 'react'
import { Check, Link2 } from 'lucide-react'

export default function CopyLink({ path, label }: { path: string, label: string }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle')
  const url = new URL(path, location.href).href

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopy('copied')
    } catch {
      setCopy('manual')
    }
  }

  return copy === 'manual'
    ? <input className="copy-address" autoFocus readOnly aria-label={label} onFocus={event => event.target.select()} value={url} />
    : <button className="plain" onClick={copyLink}>{copy === 'copied'
      ? <><Check size={15} />Copied</> : <><Link2 size={15} />Copy link</>}</button>
}
