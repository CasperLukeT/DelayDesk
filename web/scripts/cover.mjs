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
  } finally {
    await browser.close()
  }
} finally {
  server.httpServer.close()
}
