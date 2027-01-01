import { chromium } from 'playwright'
import { TEMPLATES } from '../src/data/templates.ts'

const base = process.env.STUDIO_URL || 'http://127.0.0.1:5180'
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const user = 'annfam' + Date.now().toString().slice(-6)
await page.goto(base + '/login')
await page.getByTestId('auth-tab-register').click()
await page.getByTestId('auth-username').fill(user)
await page.getByTestId('auth-password').fill('checkpass1')
await page.getByTestId('auth-confirm').fill('checkpass1')
await page.getByTestId('auth-submit').click()
await page.getByTestId('user-pill').waitFor({ timeout: 20000 })
await page.goto(base + '/studio')

const failures = []
for (const template of TEMPLATES) {
  await page.getByTestId('chart-type-trigger').click()
  await page.getByLabel('搜索绘图类型').fill(template.name)
  await page.getByRole('option', { name: template.name }).first().click()
  await page.waitForTimeout(template.engine === 'plotly' ? 1200 : 500)
  await page.getByRole('button', { name: '图层' }).click()
  await page.getByTestId('add-object-rect').click()
  await page.waitForTimeout(250)
  const hit = page.locator('.canvas-object-layer g[data-object-id]:not([data-object-id^="__axis_title__"]) [data-object-hit="true"]').first()
  const box = await hit.boundingBox().catch(() => null)
  if (!box) {
    failures.push(template.id + ': missing annotation hit')
    continue
  }
  const target = await page.evaluate(({ x, y }) => {
    const node = document.elementFromPoint(x, y)
    return node?.getAttribute('data-object-hit') || node?.closest('[data-object-id]')?.getAttribute('data-object-id') || ''
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
  const inputs = page.locator('.object-properties input[type="number"]')
  const before = { x: Number(await inputs.nth(0).inputValue()), y: Number(await inputs.nth(1).inputValue()) }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 36, box.y + box.height / 2 + 20, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(150)
  const after = { x: Number(await inputs.nth(0).inputValue()), y: Number(await inputs.nth(1).inputValue()) }
  if (!target || (after.x === before.x && after.y === before.y)) failures.push(`${template.id}: drag failed target=${target} ${before.x},${before.y} -> ${after.x},${after.y}`)
  else console.log(template.id, 'dragged', before.x, before.y, '->', after.x, after.y)
  await page.getByRole('button', { name: '样式' }).click().catch(() => {})
}

await browser.close()
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('Annotation drag passed on every chart template')
