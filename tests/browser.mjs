import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { preview } from 'vite'
import { PNG } from 'pngjs'
const base = process.env.CHART_IMAGES || (process.env.USERPROFILE || '.') + '/Desktop/ddr'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'msedge',
  headless: true,
})
const server = await preview({
  base: '/ddr/',
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
fs.mkdirSync('.check', { recursive: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 870 } })
page.setDefaultTimeout(4200)
await page.route('**/guides/catalog.json', (route) =>
  route.fulfill({ json: JSON.parse(fs.readFileSync('src/samples.json', 'utf8')) }),
)
const errs = []
page.on('request', (r) => {
  const path = new URL(r.url()).pathname
  if (/\/guides\/(?!catalog\.json$|index\.json$).*\.json$/.test(path))
    errs.push('Unexpected precomputed route request ' + path)
})
page.on('pageerror', (e) => errs.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errs.push(m.text())
})
const go = (name) => page.getByRole('button', { name, exact: true }).first().click()
const snap = (name) => page.screenshot({ path: '.check/' + name + '.png', fullPage: true })
const time = async () => +(await page.locator('.timeline input').inputValue())
async function checkNotes() {
  const src = PNG.sync.read(fs.readFileSync('public/receptor.png'))
  const url = await page.locator('#noteSheet').getAttribute('href')
  const sheet = PNG.sync.read(Buffer.from(url.split(',')[1], 'base64'))
  const size = src.height
  assert.equal(sheet.height, size)
  assert.equal(sheet.width, 6 * size)
  // Check the first and last visible pixel on every scanline. This catches
  // flattened tips, extra outlines and stray pixels from the other frame.
  function bounds(img, frame, y) {
    const alpha = (x) => img.data[4 * (img.width * y + size * frame + x) + 3]
    let left = 0,
      right = size - 1
    while (left < size && !alpha(left)) left++
    while (right >= 0 && !alpha(right)) right--
    return [left, right]
  }
  for (let y = 0; y < size; y++) {
    const expected = bounds(src, 0, y)
    for (let i = 0; i < 6; i++) assert.deepEqual(bounds(sheet, i, y), expected)
  }
  const color = (i) => {
    const k = 4 * (sheet.width * (size / 2) + size * i + size / 2)
    assert.equal(sheet.data[k + 3], 255)
    return sheet.data.subarray(k, k + 3).toString('hex')
  }
  assert.equal(new Set(Array.from({ length: 6 }, (_, i) => color(i))).size, 6)
}
async function checkField(down = false) {
  const layout = await page.locator('.highway > svg').evaluate((svg) => {
    const field = svg.getBoundingClientRect()
    const [left, right] = Array.from(svg.querySelectorAll('use[href^="#receptor"]'), (el) =>
      el.getScreenCTM(),
    )
    return { height: field.height, target: left.f - field.y, pitch: right.e - left.e }
  })
  const inset = down ? layout.height - layout.target : layout.target
  assert.ok(Math.abs(inset / layout.height - 125 / 720) < 0.005)
  assert.ok(Math.abs(layout.pitch / layout.height - 96 / 720) < 0.005)
  return layout.height
}
try {
  await page.goto('http://127.0.0.1:4173/ddr/', { waitUntil: 'networkidle' })
  assert.equal(await page.evaluate(() => localStorage.getItem('sl-charts')), '[]')
  assert.equal(await page.title(), 'StepLab · DDR footwork trainer')
  await checkNotes()
  assert.ok((await checkField()) >= 570)
  assert.equal(
    await page.locator('footer a').first().getAttribute('href'),
    'https://ko-fi.com/alexc99xd',
  )
  assert.equal(
    await page.locator('footer a').last().getAttribute('href'),
    'https://discord.gg/saBvb4Dnt',
  )
  assert.deepEqual(await page.locator('.loads strong').allTextContents(), [
    'Speed',
    'Movement',
    'Technical',
    'Stamina',
  ])
  for (const [width, height] of [
    [1366, 768],
    [1280, 870],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      return (
        rect('.mini').right <= rect('.loads').left &&
        rect('.mini').top === rect('.loads').top &&
        Math.max(rect('.overview').bottom, rect('.player').bottom) <= innerHeight
      )
    })
  }
  assert.equal(await page.locator('.pad image[href="./1012347_Back.png"]').count(), 5)
  await snap('practice')
  await go('Scoring')
  assert.equal(await page.locator('.scoring tbody tr').count(), 5)
  await page.getByText('Fatigue and recovery', { exact: true }).click()
  await snap('scoring')
  await go('Practice')
  await page.getByLabel('Player view').selectOption('Bar view')
  await page.getByLabel('Player holding the support bar').waitFor()
  assert.equal(await page.locator('.dancer use[href="#receptor"]').count(), 1)
  assert.equal(await page.locator('.dancer image[href="./1012347_Back.png"]').count(), 5)
  await snap('bar')
  await page.getByLabel('Scroll speed').selectOption('10')
  assert.ok(Math.abs((await time()) - 14.55) < 0.001)
  await page.getByLabel('Scroll speed').selectOption('0.05')
  await page.getByLabel('Scroll speed').selectOption('1.75')
  await go('Next step')
  await go('Next step')
  await snap('scoobie')
  await go('Previous step')
  await go('Previous step')
  await page.getByLabel('Player view').selectOption('Pad view')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('phone')
  assert.ok((await checkField()) >= 280)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.setViewportSize({ width: 1280, height: 870 })
  await go('Play')
  await page.waitForTimeout(700)
  await go('Pause')
  assert.ok((await time()) > 14.85)
  await go('Upscroll')
  await checkField(true)
  await go('Toggle fullscreen')
  await page.locator('.player.full').waitFor()
  await checkField(true)
  await go('Toggle fullscreen')
  await page.locator('.player.full').waitFor({ state: 'detached' })
  await go('Back to start')
  await go('Next step')
  assert.equal(await time(), 0.3)
  await page.keyboard.press('ArrowLeft')
  assert.equal(await time(), 0)
  await page.getByLabel('Playback speed').selectOption('0.5')
  await go('View full chart')
  const topOf = async (measure) =>
    (await page.getByRole('button', { name: 'Jump to measure ' + measure, exact: true }).boundingBox()).y
  assert.ok((await topOf(7)) > (await topOf(8)))
  await page.locator('.measureColumn').first().screenshot({ path: '.check/column.png' })
  await go('Jump to measure 24')
  assert.equal(await time(), 20.4)
  await go('Loop')
  await page.getByLabel('First measure').fill('10')
  await page.getByLabel('Last measure').fill('10')
  await go('Set loop')
  assert.ok(Math.abs((await time()) - 3.6) < 0.001)
  await go('Play')
  await page.waitForTimeout(2900)
  await go('Pause')
  assert.ok((await time()) >= 3.6 && (await time()) < 4.8)
  await go('M10–10')
  await go('Turn loop off')
  await go('Save to deck')
  await page.getByLabel('Card name').fill('Test card')
  await go('Save card')
  await go('Review deck')
  await go('Reveal route')
  const playback = page.locator('.reviewPlayback')
  for (const selector of ['.pad', '.dancer', '.highway svg']) {
    assert.ok(await playback.locator(selector).first().isVisible())
  }
  assert.equal(await playback.locator('select').count(), 0)
  await snap('deck')
  assert.equal(await page.getByText('How did it feel?').count(), 0)
  assert.ok(
    await page
      .locator('.review .readGuide')
      .innerText()
      .then((t) => t.includes('bottom to top')),
  )
  assert.ok(await page.locator('.strip').evaluate((el) => el.scrollTop > 0))
  await go('Next card')
  assert.equal(await playback.count(), 0)
  await page.getByText('Test card').click()
  await go('Reveal route')
  await go('Practice loop')
  await go('Pause')
  await go('Chart editor')
  assert.equal(await page.locator('.practiceDesk + #chart-editor').count(), 1)
  await go('View measure 11')
  await page.getByRole('heading', { name: 'Measure 11', exact: true }).waitFor()
  await go('View measure 10')
  await page
    .getByRole('group', { name: 'Preferred techniques for this measure' })
    .getByRole('button', { name: 'Least technical' })
    .click()
  await page.locator('.footchoice button').nth(1).click()
  await page.locator('.editrow input').first().fill('0.5')
  await page.keyboard.press('Tab')
  await snap('editor')
  await go('Undo')
  await go('Replay')
  await go('Footwork settings')
  assert.equal(
    await page
      .locator('dialog')
      .getByText(/Fun play|Footswitch freeze|Freeze-switch/)
      .count(),
    0,
  )
  const limits = () =>
    page
      .locator('.techOption input[aria-label$="double step threshold"]')
      .evaluateAll((nodes) => nodes.map((n) => n.value))
  assert.deepEqual(await limits(), ['100', '180', '300', '200', '180'])
  assert.deepEqual(
    await page
      .locator('.choices button')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label'))),
    ['Play as intended', 'Balanced', 'Least technical', 'Preserve stamina', 'Strat (Beta)'],
  )
  await page.locator('dialog .thresholdGuide svg').getByText('600 ms').waitFor({ state: 'attached' })
  await page.getByRole('img', { name: /Crossover LRL .*Double step LLR .*Full beat LL/ }).waitFor()
  await page.getByLabel('Least technical double step threshold').press('ArrowLeft')
  await page.getByLabel('Balanced double step threshold').press('ArrowRight')
  assert.deepEqual(await limits(), ['100', '185', '295', '200', '180'])
  const scoobie = page.getByLabel('Balanced Scoobie threshold')
  const linked = page.getByLabel('Balanced lock Scoobie to double step')
  assert.ok(await scoobie.isDisabled())
  assert.equal(await scoobie.inputValue(), '185')
  await linked.uncheck()
  await scoobie.press('ArrowLeft')
  assert.equal(await scoobie.inputValue(), '185')
  await scoobie.press('ArrowRight')
  await page.getByText('At 190 BPM, would you double step or do the Scoobie?').waitFor()
  await linked.check()
  assert.equal(await scoobie.inputValue(), '185')
  await page.getByText('Please apply footwork changes.').waitFor()
  await go('Reset Balanced to 180 BPM')
  await go('Options')
  await page.getByLabel(/How do you hit Up/).selectOption('R')
  await page.getByLabel('Left and right footswitch threshold').press('ArrowRight')
  const verticalSwitch = page.getByLabel('Up and down footswitch threshold')
  assert.equal(await verticalSwitch.inputValue(), '350')
  await verticalSwitch.press('End')
  assert.equal(await verticalSwitch.inputValue(), '600')
  await page.getByText('Allow brackets').click()
  await go('Playstyle')
  await page.locator('dialog').getByRole('button', { name: 'Preserve stamina', exact: true }).click()
  await go('Apply footwork')
  await go('Footwork settings')
  assert.deepEqual(await limits(), ['100', '180', '295', '200', '180'])
  await go('Options')
  assert.equal(await page.getByLabel('Left and right footswitch threshold').inputValue(), '345')
  assert.ok(await page.getByLabel('Left and right footswitch threshold').isDisabled())
  assert.equal(await page.getByLabel(/How do you hit Up/).inputValue(), 'R')
  assert.ok(await verticalSwitch.isDisabled())
  assert.equal(await verticalSwitch.inputValue(), '600')
  await page.getByText(/Preserve stamina chooses when to switch feet/).waitFor()
  await go('Apply footwork')
  await go('Import chart')
  await page.locator('input[type=file]').setInputFiles({
    name: 'Example.sm',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '#TITLE:Mine test;#BPMS:0=140;#NOTES:dance-single::Hard:9::1000 M001 0000 0100;',
    ),
  })
  await go('Hard 9')
  await go('Open chart')
  await page.getByLabel('Mine · Avoid Left').first().waitFor()
  assert.equal(await page.locator('h1').innerText(), 'Mine test')
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await page.locator('h1').innerText(), 'Mine test')
  await page.getByLabel('Turn mod').selectOption('Mirror')
  await go('Save to deck')
  await page.getByLabel('Card name').fill('Imported card')
  await go('Save card')
  await page.getByTitle('Choose chart').click()
  await page.getByLabel('Folder').selectOption('Imports')
  await go('Delete local import Mine test Hard 9')
  await go('Cancel')
  await go('Delete local import Mine test Hard 9')
  await go('Delete import')
  await page.getByRole('button', { name: 'Delete import', exact: true }).waitFor({ state: 'detached' })
  await page.reload({ waitUntil: 'networkidle' })
  assert.notEqual(await page.locator('h1').innerText(), 'Mine test')
  assert.equal(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('sl-charts')).some((c) => c.title === 'Mine test'),
    ),
    false,
  )
  assert.equal(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('sl-cards')).some((c) => c.name === 'Imported card'),
    ),
    false,
  )
  if (fs.existsSync(base)) {
    await go('Import chart')
    const file = base + '/IMG_5652.png'
    await page.locator('input[type=file]').setInputFiles(file)
    await page.getByLabel('Chart title').fill('Test Boss')
    await go('Open chart')
    await go('Timing (2)')
    await go('Stop')
    await page.getByLabel('Measure', { exact: true }).last().fill('10')
    await page.getByLabel('Beat', { exact: true }).last().fill('1.5')
    await page.getByLabel('Stop (seconds)').fill('2')
    await go('Save timing')
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal(await page.locator('h1').innerText(), 'Test Boss')
    await go('Play')
    await page.waitForTimeout(1940)
    await go('Pause')
    assert.equal(await page.locator('.stopped').innerText(), 'STOP')
    await snap('boss')
    await go('Import chart')
    await page
      .locator('input[type=file]')
      .setInputFiles(base + '/' + fs.readdirSync(base).find((n) => n.startsWith('109P')))
    await go('Open chart')
    assert.equal(await page.locator('dialog').count(), 1)
    await page.getByLabel('Starting BPM').fill('180')
    await page.getByLabel('New BPM').fill('360')
    await go('Open chart')
    await snap('ice')
  }
  await page.getByTitle('Choose chart').click()
  await page.getByLabel('Search songs').fill('Boss Rush')
  await page.locator('dialog').getByText('Boss Rush', { exact: true }).first().click()
  await page.getByTitle('Seek to measure 11', { exact: true }).click()
  await snap('holds')
  const selectChart = async (title) => {
    await page.getByTitle('Choose chart').click()
    await page.getByLabel('Search songs').fill(title)
    await page.locator('dialog').getByText(title, { exact: true }).first().click()
  }
  const jumpTo = async (m) => {
    await go('View full chart')
    const down = await page.locator('.fullChart.down').count()
    const col = page.locator('.measureColumn').first()
    const first = (await col.locator('button').first().boundingBox()).y
    const second = (await col.locator('button').nth(1).boundingBox()).y
    assert.equal(first > second, !!down)
    await go('Jump to measure ' + m)
  }
  await selectChart('海神 (Wadatsumi)')
  await jumpTo(76)
  await go('Next step')
  assert.ok((await page.locator('.highway [data-cue="transfer"]').count()) > 0)
  await snap('handoff')
  await selectChart('Healing-D-Vision')
  await jumpTo(81)
  await page.getByText('Double step 10/10', { exact: true }).waitFor()
  await snap('healing')
  await selectChart('Horatio')
  await jumpTo(5)
  await page.getByText('Shock · Center both feet', { exact: true }).waitFor()
  await snap('shocks')
  await selectChart('Butterfly Twist')
  await jumpTo(43)
  await go('Chart editor')
  await snap('freeze')
  await go('Practice')
  await selectChart('smooooch・∀・')
  await go('Footwork settings')
  assert.equal(await page.getByText('Fun play · No bar').count(), 0)
  await go('Options')
  await page.getByText('Ghost steps · Beta').click()
  await snap('settings')
  await go('Apply footwork')
  await jumpTo(77)
  await go('Next step')
  await snap('ghostSteps')
  assert.equal(await page.locator('footer a').count(), 2)
  await page.getByTitle('Choose chart').click()
  await page.getByLabel('Search songs').fill('endymion')
  await page.getByLabel('Level', { exact: true }).selectOption('19')
  await page.locator('.library button').click()
  await page.locator('h1').filter({ hasText: 'ENDYMION' }).waitFor()
  await page.getByText('925 steps', { exact: true }).waitFor({ state: 'attached' })
  await page.getByTitle('Choose chart').click()
  await page.getByLabel('Search songs').fill('Cosy')
  await page.getByLabel('Level', { exact: true }).selectOption('18')
  await page.getByLabel('Folder').selectOption('Ghoststep')
  await page.locator('.library button').click()
  await page.getByLabel('Turn mod').selectOption('Mirror')
  await page.getByLabel('Turn mod').selectOption('Left')
  await page.getByLabel('Turn mod').selectOption('Right')
  await go('Share / load seed')
  const url = await page.getByText('Download seed', { exact: true }).getAttribute('href')
  await page.getByLabel('Guide seed').fill(decodeURIComponent(url.split(',')[1]))
  await go('Load seed')
  assert.equal(await page.getByLabel('Turn mod').inputValue(), 'Right')
  await page.getByLabel('Turn mod').selectOption('Normal')
  await page.getByLabel('Turn mod').selectOption('Right')
  assert.equal(await page.locator('h1').innerText(), 'Cosy Catastrophe')
  await go('Step algorithm')
  assert.equal(await page.locator('.routeExample').count(), 5)
  await go('Practice')
  assert.deepEqual(errs, [])
  console.log('Browser workflow passed')
} catch (e) {
  console.log(e, errs)
  await snap('err')
  process.exitCode = 1
} finally {
  await browser.close()
  server.httpServer.close()
}
