import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ArrowRight, MapPin, X } from 'lucide-react'
import { dateLabel, format, type Replay } from './domain'
import { plannerPath } from './plannerLink'

export function Dialog({ title, children, close, className, actions }: {
  title: string, children: ReactNode, close: () => void, className?: string, actions?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const current = dialog.current!
    current.showModal()
    return () => current.close()
  }, [])
  return <dialog className={className} ref={dialog} onCancel={close} aria-label={title} onClick={event => {
    if (event.target === dialog.current) close()
  }}>
    <article>
      <div className="panel-header">
        <h2 tabIndex={-1}>{title}</h2>
        {actions}
        <button aria-label="Close dialog" onClick={close}><X size={20} /></button>
      </div>
      {children}
    </article>
  </dialog>
}

export function Method({ data, close }: { data: Replay, close: () => void }) {
  const day = '2018-08-07'
  const example = plannerPath({ day, capacity: 20, policy: 'deadline', destination: 'SP' })
  return <Dialog title="How the replay works" close={close} className="guide">
    <ol>
      <li><h3>Choose who goes first</h3>
        <p>Set the number of express spots. Start with travel time, then compare the earliest deadline and original delay risk.</p></li>
      <li><h3>Follow a delivery</h3>
        <p>Pick a state on the map. Open an order to see how each rule ranked it and why.</p></li>
      <li><h3>Reveal outcomes</h3>
        <p>See which late deliveries each rule flagged. Review the ones you missed or compare all {Object.keys(data.days).length} days.</p></li>
    </ol>
    <section className="guide-example">
      <h3><MapPin size={16} /> São Paulo · {dateLabel(day, 0, true)}</h3>
      <p>{data.days[day].length} orders across Brazil, 20 slots. Which rule spotted more delays on deliveries to São Paulo?</p>
      <a href={example} onClick={() => { close(); window.scrollTo(0, 0) }}>Try this day <ArrowRight size={16} /></a>
    </section>
    <details>
      <summary>How the scores and ranks work</summary>
      <p>Travel time divides estimated trip length by the time left. The original risk model uses the promised window, approval timing, product and shipping details, and transit
        times from orders already delivered at approval. The map connects states. The model uses
        approximate straight-line distances between postal areas.</p>
      <p>Ranks cover the whole country. Ties use a stable order code. Search for a route like SP → PA
        or use the up and down arrows to move between orders.</p>
    </details>
    <details>
      <summary>What the data can tell us</summary>
      <p>Delivery after the promised calendar date counts as late. The record contains no experiment
        with faster shipping, so we can’t tell which delays an intervention would have prevented.</p>
      <p>The replay covers {format(data.metrics.orders)} delivered, single-seller orders.
        Excluding cancelled or undelivered orders in hindsight can bias estimates for a live queue.
        Order value excludes freight.</p>
      <p>Adapted from <a href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" target="_blank" rel="noreferrer">Olist’s Brazilian e-commerce dataset</a> under
        {' '}<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>.
        State boundaries from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>.</p>
    </details>
  </Dialog>
}
