import { screenPath } from './screenshots.mjs'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(5000)
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const snap = (name, fullPage = false) => page.screenshot({ path: screenPath(name), fullPage })
try {
  // 注入只记录排音的时间和音频参数，核对重拍、细分、测速及停止后的行为。
  await page.addInitScript(() => {
    window.clicks = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      const data = this.buffer.getChannelData(0)
      let cycles = 0
      for (let i = 1; i < data.length; i++) if (data[i - 1] <= 0 && data[i] > 0) cycles++
      window.clicks.push({ when, cycles, duration: this.buffer.duration })
      return start.call(this, when, ...args)
    }
  })
  await page.goto(pathToFileURL(resolve('慢慢弹.html')).href)
  await click('节拍器')
  await snap('metro')
  await click('开始打拍')
  await page.waitForFunction(() => window.clicks.length >= 2)
  await click('停止打拍')
  const basic = await page.evaluate(() => window.clicks)
  assert.ok(basic.every((n) => n.duration < 0.1))
  assert.ok(Math.abs(basic[1].when - basic[0].when - 1) < 0.001)
  assert.ok(basic[0].cycles > basic[1].cycles)
  console.log('独立打拍、首拍重音和 60 BPM 时值通过')
  const bpm = page.getByLabel('每分钟拍数')
  await bpm.fill('180')
  await bpm.press('Enter')
  await click('练 53231343')
  assert.equal(await bpm.inputValue(), '180')
  await page.evaluate(() => (window.clicks = []))
  await page.keyboard.press('Space')
  await page.waitForSelector('.arp-steps [aria-current]')
  await snap('metro-pattern')
  await page.waitForFunction(() => window.clicks.length >= 9)
  await page.keyboard.press('Space')
  const subs = await page.evaluate(() => window.clicks)
  assert.ok(subs[0].cycles > subs[2].cycles && subs[2].cycles > subs[1].cycles)
  assert.equal(subs[0].cycles, subs[8].cycles)
  assert.ok(Math.abs(subs[8].when - subs[0].when - 4 / 3) < 0.001)
  await click('6/8')
  await page.locator('[data-slot="switch-content"]').click()
  await page.evaluate(() => (window.clicks = []))
  await click('开始打拍')
  await page.waitForFunction(() => window.clicks.length >= 7)
  await click('练习室')
  const six = await page.evaluate(() => window.clicks)
  assert.ok(
    six[0].cycles === six[3].cycles && six[3].cycles === six[6].cycles && six[0].cycles > six[1].cycles,
  )
  await page.waitForTimeout(400)
  assert.equal((await page.evaluate(() => window.clicks)).length, six.length)
  assert.equal(await page.getByRole('button', { name: '随谱打拍' }).getAttribute('aria-pressed'), 'false')
  console.log('双细分、三细分、6/8 大拍和切换停止通过')
  await page.reload()
  await click('节拍器')
  assert.equal(await bpm.inputValue(), '180')
  assert.equal(await page.getByRole('button', { name: '6/8' }).getAttribute('aria-pressed'), 'true')
  await click('点按测速')
  await page.waitForTimeout(500)
  await click('点按测速')
  assert.ok(+(await bpm.inputValue()) > 88 && +(await bpm.inputValue()) < 132)
  await click('4/4')
  await click('2 下')
  await page.locator('[data-slot="switch-content"]').click()
  await bpm.fill('60')
  await bpm.press('Enter')
  await click('开始打拍')
  await page.waitForSelector('.arp-steps [aria-current]')
  await snap('metro-desktop', true)
  for (const width of [320, 375, 390, 430, 680, 710, 768, 900, 940, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const size = await page.evaluate(() => document.documentElement.scrollWidth)
    assert.ok(size <= width, width + 'px 横向溢出 ' + size)
    if (width === 390) await snap('metro-phone', true)
  }
  await click('练习设置')
  await click('关闭')
  assert.ok(await page.getByRole('button', { name: '开始打拍' }).isVisible())
  assert.deepEqual(errors, [])
  console.log('设置保存、点按测速、12 种窗口宽度、弹层停止通过')
} finally {
  await browser.close()
}
