import { target, unexpectedRequest } from './session.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console.error: ' + m.text())
})
page.on('request', (req) => {
  if (unexpectedRequest(req.url())) errors.push('unexpected request: ' + req.url())
})
page.setDefaultTimeout(5000)

try {
  // 不关闭伴奏，用真实 Web Audio 连接链验证吉他、节拍、伴奏三路并联并受总音量控制。
  await page.addInitScript(() => {
    const key = 'manmandan:practice:v1'
    if (!localStorage.getItem(key)) {
      localStorage.setItem(
        key,
        JSON.stringify({ index: 0, done: [], prefs: { realGuitar: false, click: false } }),
      )
    }
    window.events = []
    const destinations = new WeakMap()
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...args) {
      destinations.set(this, to)
      return connect.call(this, to, ...args)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      const nodes = []
      let current = destinations.get(this)
      while (current instanceof GainNode) {
        nodes.push(current)
        current = destinations.get(current)
      }
      const entry = {
        when,
        duration: this.buffer.duration,
        // nodes: [voiceGain, busGain, masterGain]
        busNode: nodes[1],
        masterNode: nodes[2],
      }
      window.events.push(entry)
      return start.call(this, when, ...args)
    }
  })

  await page.goto(target, { timeout: 20000 })
  await page.locator('nav').waitFor()

  // 1. 混音面板：随谱打拍关闭时节拍器滑杆显示 0%，与伴奏关闭保持一致；向右调高自动开启随谱打拍。
  await page.getByRole('button', { name: '音量', exact: true }).click()
  const clickSlider = page.getByRole('slider', { name: '节拍音量' })
  assert.equal(await clickSlider.inputValue(), '0')
  await clickSlider.press('ArrowRight')
  await page.waitForTimeout(100)
  assert.equal(await clickSlider.inputValue(), '1')
  assert.equal(await page.getByRole('button', { name: '随谱打拍' }).getAttribute('aria-pressed'), 'true')
  // 调高到 80% 方便后续校验三路独立增益值（1.00 / 0.80 / 0.65）。
  await clickSlider.fill('80')
  await page.waitForTimeout(100)
  assert.equal(await clickSlider.inputValue(), '80')
  await page.getByRole('button', { name: '关闭音量面板' }).click()

  // 2. 伴奏面板：默认开启民谣木箱鼓 65%，切换风格与开关后刷新仍持久化。
  await page.getByRole('button', { name: '节奏伴奏' }).click()
  const backingSwitch = page.getByRole('switch', { name: '开启节奏伴奏' })
  assert.equal(await backingSwitch.getAttribute('aria-checked'), 'true')
  await page.getByRole('button', { name: '流行鼓组' }).click()
  assert.equal(await page.getByRole('button', { name: '流行鼓组' }).getAttribute('aria-pressed'), 'true')
  await backingSwitch.click()
  assert.equal(await backingSwitch.getAttribute('aria-checked'), 'false')
  await backingSwitch.click()
  assert.equal(await backingSwitch.getAttribute('aria-checked'), 'true')
  await page.getByRole('button', { name: '关闭伴奏面板' }).click()

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '节奏伴奏' }).click()
  assert.equal(await page.getByRole('button', { name: '流行鼓组' }).getAttribute('aria-pressed'), 'true')
  await page.getByRole('button', { name: '关闭伴奏面板' }).click()

  // 3. 播放示范：验证三路独立增益节点（吉他 100%、节拍 80%、伴奏 65%）均连入同一总音量节点（78%）。
  await page.getByRole('button', { name: '播放', exact: true }).click()
  await page.waitForTimeout(1100)
  await page.getByRole('button', { name: '暂停', exact: true }).click()

  const summary = await page.evaluate(() => {
    const buses = new Map()
    const masters = new Set()
    for (const e of window.events) {
      if (!e.busNode || !e.masterNode) continue
      const g = Number(e.busNode.gain.value.toFixed(2))
      buses.set(g, (buses.get(g) ?? 0) + 1)
      masters.add(Number(e.masterNode.gain.value.toFixed(2)))
    }
    return { total: window.events.length, buses: [...buses.entries()], masters: [...masters] }
  })
  console.log('three-bus summary:', JSON.stringify(summary))
  assert.deepEqual(summary.masters, [0.78], '三路应共用同一个总音量节点 0.78')
  const gainValues = new Set(summary.buses.map(([g]) => g))
  assert.ok(gainValues.has(1), '缺少吉他通道 (1.00)')
  assert.ok(gainValues.has(0.8), '缺少节拍通道 (0.80)')
  assert.ok(gainValues.has(0.65), '缺少伴奏鼓组通道 (0.65)')

  // 4. 独立节拍器：选华尔兹自动切 3/4，选 6/8 抒情自动切 6/8。
  await page.getByRole('button', { name: /工具/ }).click()
  await page.getByRole('button', { name: '节拍器' }).click()
  await page.getByRole('button', { name: '华尔兹' }).click()
  assert.equal(
    await page.getByRole('button', { name: '3/4', exact: true }).getAttribute('aria-pressed'),
    'true',
  )
  await page.getByRole('button', { name: '6/8 抒情' }).click()
  assert.equal(
    await page.getByRole('button', { name: '6/8', exact: true }).getAttribute('aria-pressed'),
    'true',
  )

  // 5. 窄屏 320px / 390px 底栏与伴奏弹窗无溢出。
  await page.getByRole('button', { name: /练习/ }).first().click()
  await page.getByRole('button', { name: '练习室' }).click()
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 740 })
    await page.waitForTimeout(150)
    await page.getByRole('button', { name: '节奏伴奏' }).click()
    await page.waitForTimeout(150)
    const overflow = await page.evaluate(() => {
      const dock = document.querySelector('.play-dock')
      return {
        page: document.documentElement.scrollWidth - window.innerWidth,
        dock: dock ? dock.scrollWidth - dock.clientWidth : 0,
      }
    })
    assert.ok(overflow.page <= 1 && overflow.dock <= 1, `overflow at ${w}: ${JSON.stringify(overflow)}`)
    await page.getByRole('button', { name: '关闭伴奏面板' }).click()
  }

  assert.deepEqual(errors, [])
  console.log('三路合奏、伴奏持久化、混音滑杆与窄屏布局全部通过')
} finally {
  await browser.close()
}
