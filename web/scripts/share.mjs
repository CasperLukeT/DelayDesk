import assert from 'node:assert/strict'

export async function storyPreviews(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:4173/')
  await page.getByRole('heading', { name: 'Which orders ship first?' }).waitFor()
  await page.locator('.story-sunset').evaluate(img => img.decode())
  await page.evaluate(() => document.fonts.ready)
  const alt = await page.locator('meta[property="og:image:alt"]').getAttribute('content')
  const [orders, slots] = await page.locator('.story-lead b').allTextContents()
  assert.ok(alt.includes(slots.split(' ')[0] + ' of ' + orders.split(' ')[0]))

  const poster = await page.addStyleTag({ content: `
    .story-source, .story-skip, .story-choices, .story-place { display: none }
    .story-header .story-logo { margin: auto; font-size: 30px }
    .story-main { padding-top: 0 }
    .story h1 { font-size: 86px; margin-top: 0 }
    .story-lead { font-size: 26px }
  ` })
  await page.screenshot({ path: 'dist/share.png' })
  await poster.evaluate(style => style.remove())

  for (const [width, height, file] of [[1440, 850, 'start'], [390, 812, 'start-mobile']]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: 'dist/' + file + '.png' })
    await page.getByRole('link', { name: width === 390 ? 'Most likely to be late' : 'Due soonest' }).click()
    await page.getByRole('heading', { name: width === 390 ? 'You spotted 2 late orders.' : 'You spotted 3 late orders.' }).waitFor()
    assert.equal(await page.locator('.story-dots .lit').count(), 5)
    await page.getByRole('link', { name: 'See all 55 days' }).click()
    await page.getByRole('heading', { name: 'Deadlines won overall.' }).waitFor()
    assert.deepEqual(await page.locator('.story-score strong').allTextContents(), ['113 late', '76 late'])
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.getByRole('link', { name: 'DelayDesk' }).click()
    await page.getByRole('link', { name: 'Due soonest' }).waitFor()
  }
  await page.close()
}
