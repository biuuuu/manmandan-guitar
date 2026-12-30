import { startPage, actions } from './session.mjs'
import { screenPath } from './screenshots.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { clickSounds } from '../../src/lib/click.ts'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(5000)
const click = actions(page)
const snap = (name, fullPage = false) => page.screenshot({ path: screenPath(name), fullPage })
try {
  // 注入只记录排音的时间和音频参数，核对重拍、细分、测速及停止后的行为。
  await page.addInitScript(() => {
    window.clicks = []
    // 顺着真实 Web Audio 连接读取增益，避免只验证滑杆显示的百分比。
    const destinations = new WeakMap()
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...args) {
      destinations.set(this, to)
      return connect.call(this, to, ...args)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      const data = this.buffer.getChannelData(0)
      let cycles = 0
      for (let i = 1; i < data.length; i++) if (data[i - 1] <= 0 && data[i] > 0) cycles++
      const nodes = []
      let current = destinations.get(this)
      while (current instanceof GainNode) {
        nodes.push(current)
        current = destinations.get(current)
      }
      // start 调用时只是排音，平滑音量还没生效。音频时钟实际经过起音以后再采样。
      const entry = { when, cycles, duration: this.buffer.duration, signature: data[100], gains: [] }
      window.clicks.push(entry)
      const sample = () => {
        if (this.context.currentTime < when + 0.04) {
          requestAnimationFrame(sample)
          return
        }
        entry.gains = nodes.map((n) => n.gain.value)
      }
      requestAnimationFrame(sample)
      return start.call(this, when, ...args)
    }
  })
  await startPage(page)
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
  assert.equal(
    await page.getByRole('button', { name: '6/8', exact: true }).getAttribute('aria-pressed'),
    'true',
  )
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
  await click('1 下')
  const slider = page.getByRole('slider', { name: '节拍音量' })
  const master = page.getByRole('slider', { name: '总音量' })
  await slider.press('End')
  assert.equal(await master.inputValue(), '78')
  const sounds = page.getByRole('group', { name: '节拍音色' }).getByRole('button')
  assert.deepEqual(await sounds.allTextContents(), clickSounds)
  const samples = new Map()
  for (const name of clickSounds) {
    await page.evaluate(() => (window.clicks = []))
    await click(name)
    await page.waitForFunction(() => window.clicks.length === 2)
    const [strong, beat] = await page.evaluate(() => window.clicks)
    samples.set(name, [strong.signature, beat.signature])
    assert.ok(Math.abs(beat.when - strong.when - 0.31) < 0.001)
  }
  assert.equal(new Set([...samples.values()].map(([accent]) => accent)).size, clickSounds.length)
  await click('静音节拍')
  assert.equal(await slider.inputValue(), '0')
  await page.reload()
  await page.getByRole('button', { name: '恢复节拍声音' }).waitFor()
  assert.equal(
    await page.getByRole('button', { name: clickSounds.at(-1) }).getAttribute('aria-pressed'),
    'true',
  )
  await click('恢复节拍声音')
  assert.equal(await slider.inputValue(), '100')
  await bpm.fill('180')
  await bpm.press('Enter')
  await click('开始打拍')
  await page.waitForFunction(() => window.clicks.length > 0)
  await click('木鱼')
  await page.waitForFunction(() => window.clicks.length >= 5)
  await click('停止打拍')
  const live = await page.evaluate(() => window.clicks)
  assert.equal(live[0].signature, samples.get(clickSounds.at(-1))[0])
  assert.equal(live[3].signature, samples.get('木鱼')[1])
  assert.equal(live[4].signature, samples.get('木鱼')[0])
  for (let n = 1; n < live.length; n++) assert.ok(Math.abs(live[n].when - live[n - 1].when - 1 / 3) < 0.002)
  // 换到课谱，确认节拍的音色和增益沿用，吉他和节拍分别经过自己的增益，再进入同一个总音量。
  await slider.press('ArrowLeft')
  assert.equal(await slider.inputValue(), '99')
  await click('练习室')
  await click('随谱打拍')
  const beatSwitch = page.getByRole('switch', { name: '开启随谱打拍' })
  assert.equal(await beatSwitch.getAttribute('aria-checked'), 'false')
  assert.equal(await slider.inputValue(), '99')
  assert.equal(await page.getByRole('button', { name: '木鱼' }).getAttribute('aria-pressed'), 'true')
  await beatSwitch.click()
  await click('关闭打拍面板')
  await page.evaluate(() => (window.clicks = []))
  await click('播放')
  await page.waitForFunction(
    () => window.clicks.length >= 2 && window.clicks.every((e) => e.gains.length > 0),
  )
  // 播放中切换音色不插入试听拍，也不改变 60 BPM 的间隔。
  await click('随谱打拍')
  await click('响指')
  await slider.fill('42')
  await page.waitForFunction(
    () => window.clicks.filter((e) => e.duration < 0.1 && e.gains.length).length >= 2,
  )
  await click('暂停')
  const events = await page.evaluate(() => window.clicks)
  const tick = events.find((e) => e.duration < 0.1)
  const second = events.filter((e) => e.duration < 0.1)[1]
  assert.ok(Math.abs(second.when - tick.when - 1) < 0.002)
  assert.equal(second.signature, samples.get('响指')[1])
  assert.ok(Math.abs(second.gains[1] - 0.42) < 0.001)
  const guitar = events.find((e) => e.duration > 1)
  assert.equal(tick.signature, samples.get('木鱼')[0])
  assert.ok(Math.abs(tick.gains[1] - 0.99) < 0.001, JSON.stringify(tick))
  assert.equal(tick.gains[2], guitar.gains[2])
  assert.equal(guitar.gains[1], 1)
  assert.ok(Math.abs(guitar.gains[2] - 0.78) < 0.001)
  console.log(clickSounds.length + ' 种音色、静音恢复、记忆音量、切换不重置节奏和随谱增益通过')
  await page.reload()
  await click('随谱打拍')
  assert.equal(await slider.inputValue(), '42')
  assert.equal(await page.getByRole('button', { name: '响指' }).getAttribute('aria-pressed'), 'true')
  await beatSwitch.click()
  assert.equal(await beatSwitch.getAttribute('aria-checked'), 'false')
  assert.deepEqual(await sounds.allTextContents(), clickSounds)
  for (const sound of clickSounds) {
    await page.evaluate(() => (window.clicks = []))
    await click(sound)
    await page.waitForFunction(() => window.clicks.length === 2)
    const pair = await page.evaluate(() => window.clicks.map((e) => e.signature))
    assert.deepEqual(pair, samples.get(sound))
    assert.equal(await beatSwitch.getAttribute('aria-checked'), 'true')
  }
  await page.keyboard.press('Escape')
  assert.equal(await beatSwitch.count(), 0)
  await click('音量')
  assert.equal(await slider.inputValue(), '42')
  await click('随谱打拍')
  assert.equal(await page.getByRole('slider', { name: '吉他示范音量' }).count(), 0)
  await slider.fill('0')
  assert.equal(await beatSwitch.getAttribute('aria-checked'), 'false')
  await beatSwitch.click()
  assert.equal(await slider.inputValue(), '80')
  console.log('底栏打拍开关、试听、播放中切音色与改音量、刷新记忆和混音同步通过')
  assert.deepEqual(errors, [])
  console.log('设置保存、点按测速、12 种窗口宽度、弹层停止通过')
} finally {
  await browser.close()
}
