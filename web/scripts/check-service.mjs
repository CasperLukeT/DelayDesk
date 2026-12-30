import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseURL = 'http://127.0.0.1:8000'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ baseURL })
  const snapshot = page.waitForResponse('**/api/v1/replay')
  await page.goto('/')
  const data = await (await snapshot).json()
  const day = '2018-08-01'
  const batch = data.days[day]
  const link = page.getByRole('link', { name: 'Queue as JSON' })

  async function getResult(anchor) {
    const path = await anchor.getAttribute('href')
    const response = await page.request.get(path)
    assert.equal(response.status(), 200)
    return response.json()
  }

  const queue = await getResult(link)
  assert.equal(queue.day, day)
  assert.equal(queue.eligible, batch.length)
  assert.equal(queue.orders.length, queue.capacity)
  assert.ok(!('outcomes' in queue))
  assert.ok(queue.orders.every(order => !('delay' in order)))
  const first = page.getByRole('table').getByRole('button').first()
  assert.equal(await first.innerText(), '#' + queue.orders[0].id)

  await page.getByRole('button', { name: 'Earliest deadline' }).click()
  await page.getByRole('slider', { name: 'Daily capacity' }).press('ArrowRight')
  await page.getByRole('button', { name: 'Reveal outcomes' }).click()
  const alternative = await getResult(link)
  assert.equal(alternative.policy, 'deadline')
  assert.equal(alternative.capacity, queue.capacity + 1)
  assert.equal(await first.innerText(), '#' + alternative.orders[0].id)
  const { late, flagged } = alternative.outcomes
  await page.getByText(`Your queue caught ${flagged} of ${late} late deliveries.`).waitFor()

  await page.getByRole('button', { name: 'Compare all dates' }).click()
  const totals = await getResult(page.getByRole('link', { name: 'Comparison as JSON' }))
  assert.equal(totals.capacity, alternative.capacity)
  assert.equal(totals.eligible, data.metrics.orders)
  assert.equal(totals.late, data.metrics.late)
  await page.getByText('Full dataset', { exact: true }).click()
  await page.getByText(/95,121 of 99,441 orders eligible/).waitFor()

  assert.equal((await page.request.get('/api/v1/queue/2000-01-01')).status(), 404)
  assert.equal((await page.request.get('/api/v1/compare?capacity=0')).status(), 422)
} finally {
  await browser.close()
}
