import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4173, strictPort: true } })
try {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1320, height: 824 }, deviceScaleFactor: 1.5 })
    await page.goto('http://127.0.0.1:4173/')
    await page.getByRole('table').getByRole('button').first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'dist/planner.png', animations: 'disabled' })

    await page.goto('http://127.0.0.1:4173/#performance')
    const coverage = page.getByRole('region', { name: 'Order coverage' })
    await coverage.screenshot({ path: 'dist/coverage.png', animations: 'disabled' })

    await page.getByRole('button', { name: 'Model audit' }).click()
    await page.mouse.move(0, 0)
    const audit = page.getByRole('table', { name: 'Queue results at equal capacity' })
    await audit.waitFor()
    assert.deepEqual(await audit.locator('b').allTextContents(), ['113', '76', '79', '81', '47.1'])
    await page.getByText('87–140 delays', { exact: true }).waitFor()
    await page.screenshot({ path: 'dist/audit.png', animations: 'disabled', fullPage: true })
    await page.getByText('Did the same rule win in earlier months?', { exact: false }).click()
    const earlier = page.getByRole('table', { name: 'Late deliveries flagged in earlier months' })
    assert.deepEqual(await earlier.getByRole('row').nth(3).getByRole('cell').allTextContents(), ['620', '27', '223', '250'])
    await page.getByRole('button', { name: '1–26 Aug' }).click()
    await page.getByText('62–107 delays', { exact: true }).waitFor()
    assert.deepEqual(await audit.locator('b').allTextContents(), ['86', '27', '32', '35', '27.6'])
    await page.getByRole('button', { name: 'Logistic', exact: true }).click()
    await page.getByText('0.685', { exact: true }).waitFor()

    await page.goto('http://127.0.0.1:4173/#segments')
    await page.getByRole('region', { name: 'Investigation' }).waitFor()
    await page.screenshot({ path: 'dist/segments.png', animations: 'disabled', fullPage: true })

    await page.goto('http://127.0.0.1:4173/#budget')
    await page.getByRole('region', { name: 'Estimated net benefit' }).locator('.recharts-line-curve').first().waitFor()
    await page.screenshot({ path: 'dist/budget.png', animations: 'disabled', fullPage: true })

    await page.goto('http://127.0.0.1:4173/#playbook/DD-02')
    await page.getByRole('article', { name: 'What changed in August?' }).waitFor()
    await page.locator('img[src="./handbook.svg"]').evaluate(img => img.decode())
    await page.screenshot({ path: 'dist/playbook.png', animations: 'disabled', fullPage: true })

    await page.getByRole('button', { name: 'Assistant', exact: true }).click()
    await page.getByRole('region', { name: 'Evidence from DD-02' }).waitFor()
    await page.getByText('Saved example · Qwen3 4B').waitFor()
    assert.equal(await page.getByLabel('Ask your local model').count(), 0)
    const chart = page.getByRole('figure', { name: 'Late deliveries flagged', exact: true })
    assert.deepEqual(await chart.locator('b').allTextContents(), ['49', '27', '27', '86'])
    await page.screenshot({ path: 'dist/assistant.png', animations: 'disabled', fullPage: true })
    await page.context().setOffline(true)
    await page.getByRole('region', { name: 'Related questions' }).getByRole('link', { name: /São Paulo/ }).click()
    await page.getByRole('region', { name: 'Evidence from DD-03' }).waitFor()
    await page.getByRole('link', { name: 'Actual savings', exact: true }).click()
    await page.getByText('Insufficient evidence').waitFor()
    await page.setViewportSize({ width: 390, height: 800 })
    await page.getByLabel('Select a saved question').selectOption('cost')
    await page.getByText('47.3%', { exact: true }).waitFor()
    await page.getByText('70.3%', { exact: true }).waitFor()
    await page.context().setOffline(false)
    await page.reload()
    await page.getByRole('link', { name: /DD-06/ }).click()
    await page.getByRole('article', { name: 'When does faster shipping break even?' }).waitFor()
    await page.setViewportSize({ width: 1320, height: 824 })

    if (process.argv.includes('--verify-search')) {
      page.on('pageerror', error => console.error('::error::' + error.message))
      page.on('console', message => {
        if (message.text().startsWith('Semantic search unavailable')) console.error('::error::' + message.text())
      })
      const input = page.getByRole('textbox', { name: 'Search the playbook' })
      const toggle = page.getByRole('switch', { name: 'Search by meaning' })
      await input.fill('Did the model stay ahead in the second month?')
      await page.getByText('No matching notes').waitFor()
      await toggle.click()
      await page.getByText('MiniLM on this device', { exact: true }).waitFor()
      await page.getByRole('article', { name: 'What changed in August?' }).waitFor()
      await page.context().setOffline(true)
      await page.getByRole('button', { name: 'Do cancellations count?' }).click()
      await page.getByRole('article', { name: 'Which orders were excluded?' }).waitFor()
      await page.setViewportSize({ width: 320, height: 740 })
      await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth)
      await toggle.click()
      await page.getByText('No matching notes').waitFor()
      await page.context().setOffline(false)
    }
  } finally {
    await browser.close()
  }
} finally {
  server.httpServer.close()
}
