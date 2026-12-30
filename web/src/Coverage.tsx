import { useState } from 'react'
import { Database } from 'lucide-react'
import { format, percent, type Replay } from './domain'
import './coverage.css'

const reasons: Record<string, string> = {
  not_delivered: 'No completed delivery',
  multiple_sellers: 'Multiple sellers',
  early_timestamp: 'Delivery before approval',
  missing_approval: 'Missing approval time',
  missing_delivery: 'Missing delivery time',
  past_deadline: 'Deadline before approval',
  missing_items: 'Missing item records',
}

export function Coverage({ counts }: { counts: Replay['coverage'] }) {
  const [scope, setScope] = useState<keyof typeof counts>('replay')
  const { orders, items, included, includedItems, excluded } = counts[scope]
  const omitted = orders - included
  const exclusions = Object.entries(excluded).sort((a, b) => b[1] - a[1])

  return <section className="panel coverage" aria-labelledby="coverage-title">
    <div className="panel-header">
      <h2 id="coverage-title"><Database size={18} />Order coverage</h2>
      <div className="segments" role="group" aria-label="Order coverage period">
        <button aria-pressed={scope === 'replay'} onClick={() => setScope('replay')}>Replay dates</button>
        <button aria-pressed={scope === 'source'} onClick={() => setScope('source')}>Full dataset</button>
      </div>
    </div>
    <div className="coverage-grid">
      <div>
        <p>{scope === 'replay' ? 'Approvals from 1 July to 26 August 2018' : 'All Olist orders, 2016–2018'}</p>
        <div className="coverage-stat" aria-live="polite">
          <strong>{percent(included / orders)}</strong>
          <span>{format(included)} of {format(orders)} orders eligible</span>
        </div>
        <div className="coverage-track" aria-hidden="true"><i style={{ width: percent(included / orders) }} /></div>
        <p>One order can contain several items. Of {format(items)} item records, {format(includedItems)} belong
          to eligible orders. Each order takes one slot.</p>
      </div>
      <div>
        <h3>{format(omitted)} orders excluded</h3>
        <dl>
          {exclusions.map(([code, count]) => <div key={code}>
            <dt>{reasons[code] ?? code.replaceAll('_', ' ')}</dt>
            <dd>
              <span className="coverage-track" aria-hidden="true">
                <i style={{ width: percent(count / omitted) }} />
              </span>
              {format(count)}
            </dd>
          </div>)}
        </dl>
      </div>
    </div>
    <p className="coverage-foot">Each excluded order appears once, under the first rule it failed.
      The comparison covers completed deliveries from a single seller. A live queue would also include
      orders that later get cancelled or never arrive.</p>
  </section>
}
