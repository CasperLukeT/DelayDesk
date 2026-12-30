import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { format, type Replay } from './domain'

export function Dialog({ title, children, close, className, actions }: {
  title: string, children: ReactNode, close: () => void, className?: string, actions?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const current = dialog.current!
    current.showModal()
    return () => current.close()
  }, [])
  return <dialog className={className} ref={dialog} onCancel={close} aria-label={title} onClick={event => {
    if (event.target === dialog.current) close()
  }}>
    <article>
      <div className="panel-header">
        <h2>{title}</h2>
        {actions}
        <button aria-label="Close dialog" onClick={close}><X size={20} /></button>
      </div>
      {children}
    </article>
  </dialog>
}

export function Method({ metrics, close }: { metrics: Replay['metrics'], close: () => void }) {
  return <Dialog title="How the replay works" close={close}>
    <h3>One decision per order</h3>
    <p>Each date groups approvals from the same day. Set a limit on how many orders you could
      fast-track. Rank them by predicted risk or by the earliest promised date. Ties use a stable
      order code, so both policies can be replayed.</p>
    <h3>Follow a route</h3>
    <p>Pick a destination on the map or in the list. The bars show how many slots each rule gives
      that state. Ranks still cover the whole country. Search for a route like SP → PA or use
      the up and down arrows to move between orders.</p>
    <h3>What the model knew</h3>
    <p>XGBoost uses the promised window, approval timing, product and shipping details, and transit
      times from orders already delivered at approval. The map connects states. The model uses
      approximate straight-line distances between postal areas. Open any order to see which inputs
      raised or lowered its score and how each rule ranked it.</p>
    <h3>What counts as late</h3>
    <p>Delivery after the promised calendar date counts as late. Reveal outcomes to count how
      many late orders each policy flagged. The record contains no experiment with faster shipping,
      so it cannot tell us which delays an intervention would have prevented.</p>
    <h3>Scope and limitations</h3>
    <p>The historical cohort includes {format(metrics.orders)} delivered, single-seller orders.
      Cancellations and undelivered orders are outside this comparison. Selecting completed orders
      in hindsight can bias estimates for a live queue. Order value excludes freight.</p>
    <p>Adapted from <a href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" target="_blank" rel="noreferrer">Olist's Brazilian e-commerce dataset</a> under
      {' '}<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>.
      State boundaries from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>.</p>
  </Dialog>
}
