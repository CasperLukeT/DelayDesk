import assert from 'node:assert/strict'

export async function storyPreviews(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  const requests = []
  page.on('request', request => requests.push(request.url()))
  await page.goto('http://127.0.0.1:4173/')
  await page.getByRole('heading', { name: 'Spot delivery delays early.' }).waitFor()
  await page.locator('.story-sunset').evaluate(img => img.decode())
  await page.evaluate(() => document.fonts.ready)
  const totals = page.locator('.morning-bar b')
  assert.deepEqual(await totals.allTextContents(), ['405 of 599', '296 of 599'])
  assert.ok(!requests.some(url => url.includes('replay.json') || url.includes('mornings/')))
  const poster = await page.addStyleTag({ content: `
    .story-source, .story-header > a:not(.story-logo), .story-actions { display: none }
    .story-intro { align-self: center; grid-row: 1 / 3 }
    .story-header { padding: 26px 0 0 }
    .story-logo { font-size: 26px }
    .story-main { padding-top: 0 }
    .story h1 { font-size: 69px }
    .story-intro p { font-size: 20px }
  ` })
  await page.screenshot({ path: 'dist/share.png' })
  await poster.evaluate(style => style.remove())

  for (const [width, height, file] of [[1440, 850, 'start'], [390, 812, 'start-mobile']]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: 'dist/' + file + '.png' })
    const report = page.getByRole('main').getByRole('link', { name: 'View full report & analysis' })
    assert.ok(await report.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    const limits = page.getByRole('group', { name: 'Daily check limit' })
    for (const [limit, forecast, deadline] of [[5, 168, 106], [10, 274, 177], [30, 496, 401], [50, 590, 556], [20, 405, 296]]) {
      await limits.getByRole('button', { name: String(limit), exact: true }).click()
      assert.deepEqual(await totals.allTextContents(), [forecast + ' of 599', deadline + ' of 599'])
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('.slip-controls').getBoundingClientRect().bottom <= innerHeight))
      if (limit === 50) await page.getByText('34 more', { exact: true }).waitFor()
    }
  }
  await page.getByText('See the daily lists', { exact: true }).click()
  await page.getByText('8 of the 20 flagged orders arrived late.').waitFor()
  await page.getByLabel('Check method').selectOption('deadline')
  await page.getByLabel('Morning', { exact: true }).selectOption('2018-07-01')
  assert.equal(await page.locator('.daily-list tbody tr').count(), 10)
  await page.getByRole('complementary').getByRole('link', { name: 'View full report & analysis' }).click()
  await page.getByRole('heading', { name: 'Full report & analysis' }).waitFor()
  await page.getByRole('status').filter({ hasText: /109 more delays/ }).waitFor()
  const follow = page.getByRole('button', { name: 'Follow one real order' })
  assert.ok(await follow.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
  await follow.click()
  const parcel = page.getByRole('dialog')
  await parcel.getByText('Due in 2 days.', { exact: false }).waitFor()
  await parcel.getByText('5 days late', { exact: false }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: 'Open dispatch planner' }).click()
  await page.getByRole('heading', { name: 'Dispatch planner' }).waitFor()
  await page.getByRole('button', { name: 'DelayDesk', exact: true }).click()
  await page.getByRole('heading', { name: 'Spot delivery delays early.' }).waitFor()
  await page.getByRole('button', { name: '10', exact: true }).click()
  await page.getByRole('main').getByRole('link', { name: 'View full report & analysis' }).click()
  await page.waitForURL('**/#report/10')
  await page.getByRole('status').filter({ hasText: /97 more delays/ }).waitFor()
  await page.reload()
  await page.getByRole('status').filter({ hasText: /97 more delays/ }).waitFor()
  await page.getByRole('link', { name: 'Back to overview' }).click()
  await page.getByText('97 more', { exact: true }).waitFor()
  await page.close()
}
