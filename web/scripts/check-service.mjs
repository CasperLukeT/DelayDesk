import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const baseURL = 'http://127.0.0.1:8000'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ baseURL })
  const report = await (await page.request.get('/api/v1/mornings')).json()
  await page.goto('/#checks')
  await page.getByText('15 of the 20 flagged orders arrived late.').waitFor()
  assert.equal(await page.locator('.morning-bar.model b').innerText(), report.limits[20].model.late + ' of ' + report.late)
  assert.equal((await page.request.get('/api/v1/mornings/12')).status(), 422)
  const snapshot = page.waitForResponse('**/api/v1/replay')
  await page.goto('/#planner')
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

  const explained = page.waitForResponse('**/api/v1/explanations/' + queue.orders[0].id)
  await first.click()
  const record = await (await explained).json()
  assert.equal(record.id, queue.orders[0].id)
  assert.equal(record.risk, queue.orders[0].risk)
  assert.ok(!('delay' in record))
  const score = record.factors.reduce((total, input) => total + input.logOdds, record.baseLogOdds)
  assert.ok(Math.abs(1 / (1 + Math.exp(-score)) - record.risk) <= 1e-6)
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'See the numbers' }).click()
  await dialog.getByRole('button', { name: 'Show all 12 inputs' }).click()
  assert.equal(await dialog.locator('.factor-row').count(), record.factors.length)
  await page.setViewportSize({ width: 320, height: 780 })
  await page.waitForFunction(() => document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth)
  await page.keyboard.press('Escape')
  await page.waitForURL(baseURL + '/#planner')
  await page.setViewportSize({ width: 1280, height: 800 })
  assert.equal((await page.request.get('/api/v1/explanations/00000000')).status(), 404)
  assert.equal((await page.request.get('/api/v1/explanations/xyz')).status(), 422)

  await page.getByLabel('Destination state').selectOption('SP')
  const inbound = queue.orders.flatMap((order, index) => order.to === 'SP' ? [[String(index + 1), order.id]] : [])
  assert.deepEqual(await page.locator('td.position').allTextContents(), inbound.map(row => row[0]))
  const queueDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export filtered queue to CSV' }).click()
  const queueFile = await queueDownload
  let exported = ''
  for await (const chunk of await queueFile.createReadStream()) exported += chunk.toString()
  const [header, ...rows] = exported.split('\r\n')
  assert.ok(!header.includes('days_late'))
  assert.deepEqual(rows.map(row => row.slice(1).split('","').slice(0, 2)), inbound)
  await page.getByRole('button', { name: 'Clear filter' }).click()

  await page.getByRole('button', { name: 'Earliest deadline' }).click()
  await page.getByRole('slider', { name: 'Daily capacity' }).press('ArrowRight')
  await page.getByRole('button', { name: 'Reveal outcomes' }).click()
  const alternative = await getResult(link)
  assert.equal(alternative.policy, 'deadline')
  assert.equal(alternative.capacity, queue.capacity + 1)
  assert.equal(await first.innerText(), '#' + alternative.orders[0].id)
  const { late, flagged } = alternative.outcomes
  await page.getByText(`Your queue caught ${flagged} of ${late} late deliveries.`).waitFor()
  const outcomes = page.getByRole('region', { name: 'Dispatch outcomes' })
  assert.equal(await outcomes.locator('.slots-deadline .flagged').count(), flagged)
  await outcomes.getByRole('button', { name: `Review ${late - flagged} missed` }).click()
  const missed = page.getByRole('region', { name: 'Missed delays' })
  await missed.getByRole('heading', { name: `Missed delays ${late - flagged}` }).waitFor()
  await missed.getByRole('button', { name: 'Back to queue' }).click()

  await page.getByRole('button', { name: 'Compare all dates' }).click()
  const totals = await getResult(page.getByRole('link', { name: 'Comparison as JSON' }))
  assert.equal(totals.capacity, alternative.capacity)
  assert.equal(totals.eligible, data.metrics.orders)
  assert.equal(totals.late, data.metrics.late)
  await page.getByText('Full dataset', { exact: true }).click()
  await page.getByText(/95,121 of 99,441 orders eligible/).waitFor()

  await page.getByRole('button', { name: 'Monitor', exact: true }).click()
  const checks = await getResult(page.getByRole('link', { name: 'Morning checks as JSON' }))
  const morning = checks['2018-08-10']
  assert.equal(morning.SP.review, true)
  assert.equal(morning.BR.review, false)
  await page.getByRole('button', { name: 'Overdue · 66' }).waitFor()
  await page.getByLabel('Filter open orders by route').selectOption('SP')
  const followUp = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click()
  const openFile = await followUp
  let openOrders = ''
  for await (const chunk of await openFile.createReadStream()) openOrders += chunk.toString()
  const [fields, ...records] = openOrders.split('\r\n')
  assert.ok(!fields.includes('days_late'))
  const cutoff = Date.parse('2018-08-10')
  const outstanding = Object.entries(data.days).flatMap(([approved, orders]) => orders.filter(o => {
    const age = (cutoff - Date.parse(approved)) / 86_400_000
    return o.from === 'SP' && o.to === 'SP' && age > o.days && age <= o.days + 7 && age <= o.days + o.delay
  }))
  assert.equal(outstanding.length, 64)
  assert.deepEqual(records.map(row => row.split('","')[1]).sort(), outstanding.map(o => o.id).sort())

  await page.getByRole('button', { name: 'Model audit', exact: true }).click()
  const audit = await getResult(page.getByRole('link', { name: 'Model audit as JSON' }))
  const results = audit.periods.all.queues[totals.capacity - 1]
  assert.equal(results.slots, totals.slots_used)
  assert.equal(results.planner, totals.flagged_by_risk)
  assert.equal(results.deadline, totals.flagged_by_deadline)
  await page.getByText(/What changes if we include orders/).click()
  const wider = page.getByRole('table', { name: 'Queues including unknown outcomes' })
  const selected = wider.getByRole('row').filter({ hasText: 'Earliest deadline' })
  assert.deepEqual(await selected.getByRole('cell').allTextContents(), [results.deadlineKnown, results.deadlineUnknown].map(String))
  await page.setViewportSize({ width: 320, height: 800 })
  await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth)
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.getByRole('button', { name: 'Segments', exact: true }).click()
  const details = page.getByRole('region', { name: 'Segment details' })
  await details.getByText('88 late out of 2,574 orders').waitFor()
  await details.getByText('295 late out of 3,072 orders').waitFor()
  await page.getByText('Check orders within São Paulo').waitFor()
  const csv = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export 383 late orders' }).click()
  const file = await csv
  assert.equal(file.suggestedFilename(), 'delaydesk-destination-sp-late.csv')
  let contents = ''
  for await (const chunk of await file.createReadStream()) contents += chunk.toString()
  const ids = contents.split('\r\n').slice(1).map(row => row.split('","')[1])
  const expected = Object.values(data.days).flat().filter(o => o.to === 'SP' && o.delay > 0)
  assert.deepEqual(ids.sort(), expected.map(o => o.id).sort())
  await page.getByRole('button', { name: 'Category', exact: true }).click()
  await details.getByText('Health & beauty').waitFor()
  await page.getByRole('button', { name: 'Seller', exact: true }).click()
  await page.getByText(/82 of 1,577 groups/).waitFor()
  await page.getByLabel('Minimum orders').selectOption('100')
  await page.getByText(/12 of 1,577 groups/).waitFor()
  await page.getByLabel('Find a group').fill('B2618FB3')
  await details.getByText('#B2618FB3').waitFor()
  await page.getByLabel('Find a group').fill('')
  await page.getByRole('button', { name: 'Destination', exact: true }).click()
  await page.getByRole('button', { name: 'Rio de Janeiro', exact: true }).click()
  await details.getByText('Rio de Janeiro').waitFor()
  for (const width of [942, 600, 390, 320, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForFunction(() => [...document.querySelectorAll('body, section')].every(
      element => element.scrollWidth <= element.clientWidth + 1,
    ))
  }

  await page.getByRole('button', { name: 'Budget', exact: true }).click()
  const breakdown = page.getByRole('table', { name: 'Estimated costs by policy' })
  const deadlineRow = breakdown.getByRole('row').filter({ hasText: 'Earliest deadline' })
  await deadlineRow.waitFor()
  assert.equal(await page.getByRole('slider', { name: 'Daily capacity' }).inputValue(), String(totals.capacity))
  assert.equal(await deadlineRow.getByRole('cell').nth(2).innerText(), String(totals.flagged_by_deadline))
  const budget = page.getByLabel('Daily spend limit')
  await budget.fill('0.30')
  await page.getByLabel('Cost per fast-track').fill('0.10')
  const capped = await (await page.request.get('/api/v1/compare?capacity=3')).json()
  assert.equal(await deadlineRow.getByRole('cell').nth(2).innerText(), String(capped.flagged_by_deadline))
  assert.equal(await deadlineRow.getByRole('cell').nth(5).innerText(), 'R$ ' + (capped.slots_used / 10).toFixed(2))
  await budget.fill('0')
  await page.getByText(/won’t cover one fast-track/).waitFor()
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('region', { name: 'Estimated net benefit' }).locator('.recharts-line-curve').first().waitFor()
  await deadlineRow.getByText('+R$ 244.00', { exact: true }).waitFor()
  const valueRow = breakdown.getByRole('row').filter({ hasText: 'Expected value' })
  await valueRow.getByText('−R$ 836.00', { exact: true }).waitFor()
  const decisions = page.getByRole('table', { name: 'Daily decisions by expected value' })
  const before = await decisions.innerText()
  await page.getByRole('button', { name: 'Model forecast' }).click()
  await deadlineRow.getByText('−R$ 1,902.06', { exact: true }).waitFor()
  await valueRow.getByText('+R$ 2,858.38', { exact: true }).waitFor()
  assert.equal(await decisions.innerText(), before)
  await page.getByRole('slider', { name: 'Share of delays prevented' }).press('Home')
  await deadlineRow.getByText('−R$ 4,276.00', { exact: true }).waitFor()
  await decisions.getByText('No gain', { exact: true }).first().waitFor()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  assert.equal((await download).suggestedFilename(), 'delaydesk-budget-forecast.csv')
  for (const width of [940, 721, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth)
  }

  assert.equal((await page.request.get('/api/v1/queue/2000-01-01')).status(), 404)
  assert.equal((await page.request.get('/api/v1/compare?capacity=0')).status(), 422)

  await page.getByRole('button', { name: 'Playbook', exact: true }).click()
  const search = page.getByRole('textbox', { name: 'Search the playbook' })
  const notes = page.getByRole('region', { name: 'Playbook notes' })
  const response = await page.request.post('/api/v1/ask', { data: { question: 'What changed in August?' } })
  const answer = await response.json()
  assert.equal(answer.status, 'sources_only')
  assert.equal(answer.reason, 'not_configured')
  assert.deepEqual(answer.points, [])
  assert.equal(answer.sources[0].id, 'DD-02')
  for (const [query, citation] of [['Sao Paulo', 'DD-03'], ['Break-even', 'DD-06'], ['Model inputs', 'DD-09']]) {
    const response = await page.request.get('/api/v1/playbook', { params: { q: query } })
    const [top] = await response.json()
    assert.equal(top.id, citation)
    await search.fill(query)
    await page.getByRole('article', { name: top.title }).waitFor()
    assert.ok((await notes.getByRole('button', { pressed: true }).innerText()).includes(citation))
    assert.ok((await page.getByRole('link', { name: top.sourceLabel }).getAttribute('href')).endsWith(top.source))
  }
  await search.fill('What is the weather in August?')
  await page.getByText('No matching notes').waitFor()
  await page.getByRole('button', { name: 'Browse all notes' }).click()
  await notes.getByRole('button', { name: /DD-02/ }).click()
  await page.reload()
  await page.getByRole('article', { name: 'What changed in August?' }).waitFor()
  for (const width of [320, 390, 521, 720, 861, 941, 1141, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForFunction(() => [...document.querySelectorAll('body, .topbar, article, section')].every(
      element => element.scrollWidth <= element.clientWidth + 1,
    ))
  }
  await page.context().setOffline(true)
  await search.fill('random baseline')
  await page.getByRole('article', { name: 'How many delays would a random queue catch?' }).waitFor()
  await page.context().setOffline(false)
  await page.getByRole('button', { name: 'Open Results' }).click()
  await page.getByRole('heading', { name: 'Delivery results' }).waitFor()
} finally {
  await browser.close()
}
