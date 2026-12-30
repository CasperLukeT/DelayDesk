import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ baseURL: 'http://127.0.0.1:8002' })
  await page.goto('/#assistant/route')
  const field = page.getByLabel('Ask your local model')
  const button = page.getByRole('button', { name: 'Ask', exact: true })
  await field.waitFor()
  assert.ok(await button.isDisabled())
  await page.getByText('Saved example · Qwen3 4B').waitFor()

  async function ask(question) {
    await field.fill(question)
    const received = page.waitForResponse('**/api/v1/ask', { timeout: 330_000 })
    await button.click()
    const response = await received
    assert.equal(response.status(), 200)
    assert.deepEqual(response.request().postDataJSON(), { question })
    assert.equal(new URL(page.url()).hash, '#assistant')
    await page.getByRole('article', { name: question }).waitFor()
    return response.json()
  }

  const august = await ask('Did the model stay ahead in the second month?')
  assert.equal(august.backend, process.argv[2] ?? 'pgvector')
  assert.equal(august.status, 'answered')
  assert.equal(august.model, 'qwen3:4b-instruct')
  assert.ok(august.points.length && august.points.every(point => point.note_id === 'DD-02'))
  await page.getByText('Local answer · Qwen3 4B').waitFor()
  const source = page.getByRole('region', { name: 'Evidence from DD-02' })
  for (const point of august.points) {
    await page.getByText(point.text, { exact: true }).first().waitFor()
    await source.getByText(august.sources[0][point.section], { exact: true }).waitFor()
  }

  await page.setViewportSize({ width: 390, height: 820 })
  const savings = await ask('How much did Olist save by using express delivery?')
  assert.equal(savings.status, 'no_evidence')
  assert.deepEqual(savings.points, [])
  await page.getByText('Insufficient evidence').waitFor()
  await page.getByLabel('Select a saved question').selectOption('august')
  await page.getByText('Saved example · Qwen3 4B').waitFor()
  assert.equal(await field.inputValue(), '')
} finally {
  await browser.close()
}
