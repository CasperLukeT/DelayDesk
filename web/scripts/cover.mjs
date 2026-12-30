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
