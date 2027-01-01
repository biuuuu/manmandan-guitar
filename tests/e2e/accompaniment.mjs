import { target, unexpectedRequest } from './session.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const slider = (name) => page.getByRole('slider', { name, exact: true })
const select = async (label, option) => {
  await page.getByRole('button', { name: new RegExp(label) }).click()
  await page.getByRole('listbox', { name: label }).getByRole('option', { name: option, exact: true }).click()
}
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
  assert.equal(await page.locator('.groove-grid button').count(), 9)
  assert.equal(await page.locator('.groove-grid [aria-pressed=true]').innerText(), '民谣木箱鼓')
  assert.equal(await slider('伴奏音量').inputValue(), '65')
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

  // 将三个声部依次静音，在真实增益节点上确认另外两路和总音量没有跟着变化。
  await page.evaluate(() => {
    window.channels = [1, 0.8, 0.65].map(
      (value) => window.events.find((e) => Math.abs(e.busNode.gain.value - value) < 0.001).busNode,
    )
    // 暂停后没有输入的声部会停止计算增益，接入静默源让浏览器继续处理音量渐变。
    const ctx = window.channels[0].context
    window.probe = ctx.createConstantSource()
    window.probe.offset.value = 0
    for (const node of window.channels) window.probe.connect(node)
    window.probe.start()
  })
  await click('音量')
  for (const [index, name] of ['吉他示范音量', '节拍音量', '伴奏音量'].entries()) {
    const control = slider(name)
    const before = await control.inputValue()
    await control.fill('0')
    await page.waitForFunction((i) => window.channels[i].gain.value < 0.001, index)
    assert.deepEqual(
      await page.evaluate(() => window.channels.map((node) => Math.round(node.gain.value * 100))),
      [100, 80, 65].map((n, i) => (i === index ? 0 : n)),
    )
    await control.fill(before)
    await page.waitForFunction(
      ([i, level]) => Math.abs(window.channels[i].gain.value - level / 100) < 0.001,
      [index, Number(before)],
    )
  }
  await page.evaluate(() => window.probe.stop())
  await click('关闭音量面板')
  await click('练习设置')
  assert.equal(await page.getByRole('dialog').getByRole('slider', { name: '伴奏音量' }).count(), 1)
  await click('关闭')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })

  // 从第一小节起点循环一小节，每遍加 5 BPM。对照三路实际起音时间，避免鼓声在提速时漂移。
  await page.locator('.beat[data-beat="1"]').first().click()
  await click('调节速度')
  await slider('速度').fill('120')
  await page.keyboard.press('Escape')
  await click('循环播放')
  await select('结束小节', '1')
  await page.getByText('自动提速', { exact: true }).click()
  await select('提速间隔', '1')
  await select('提速幅度', '5')
  await click('应用循环')
  await page.evaluate(() => (window.events = []))
  await click('播放')
  await page.waitForFunction(() => window.events.filter((e) => e.duration > 1).length >= 6)
  await click('暂停')
  const times = await page.evaluate(() =>
    window.channels.map((node) => window.events.filter((e) => e.busNode === node).map((e) => e.when)),
  )
  const [guitar, clicks, drums] = times
  for (let i = 0; i < 6; i++) {
    assert.equal(clicks[i], guitar[i])
    assert.ok(drums.includes(guitar[i]))
  }
  assert.ok(Math.abs(guitar[4] - guitar[0] - 2) < 0.004)
  assert.ok(Math.abs(guitar[5] - guitar[4] - 60 / 125) < 0.004)
  console.log('三路单独静音、循环和自动提速时的同步通过')

  // 4. 独立节拍器：选华尔兹自动切 3/4，选 6/8 抒情自动切 6/8。
  await page.getByRole('button', { name: /工具/ }).click()
  await page.getByRole('button', { name: '节拍器' }).click()
  await page.locator('.desk-backing summary').click()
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

  // 6/8 的六个分拍都有鼓声。中间一整小节默数，恢复时两路应同时回来。
  await page.evaluate(() => {
    const key = 'manmandan:practice:v1'
    const saved = JSON.parse(localStorage.getItem(key))
    Object.assign(saved.metronome, { bpm: 180, gaps: true, audible: 1, silent: 1 })
    localStorage.setItem(key, JSON.stringify(saved))
  })
  await page.reload()
  await click('开始打拍')
  await page.waitForFunction(() => window.events.filter((e) => e.duration < 0.1).length >= 7)
  await click('停止打拍')
  const pulses = await page.evaluate(() => window.events.filter((e) => e.duration < 0.1).map((e) => e.when))
  const hits = await page.evaluate(() => window.events.filter((e) => e.duration > 0.1).map((e) => e.when))
  assert.ok(pulses.every((t) => hits.includes(t)))
  assert.ok(hits.every((t) => pulses.includes(t)))
  assert.ok(Math.abs(pulses[6] - pulses[0] - 240 / 180) < 0.004)
  console.log('6/8 伴奏、节拍同起同停，默数一小节后同步恢复')

  // 5. 窄屏 320px / 390px 底栏与伴奏弹窗无溢出。
  await page.getByRole('button', { name: /练习/ }).first().click()
  await page.getByRole('button', { name: '练习室' }).click()
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 740 })
    await page.waitForTimeout(150)
    await click('声音')
    await click('伴奏')
    await page.locator('.phone-sheet .groove-grid').waitFor()
    await page.waitForTimeout(150)
    const overflow = await page.evaluate(() => {
      const dock = document.querySelector('.play-dock')
      return {
        sheet:
          document.querySelector('.phone-sheet-body').scrollWidth -
          document.querySelector('.phone-sheet-body').clientWidth,
        page: document.documentElement.scrollWidth - window.innerWidth,
        dock: dock ? dock.scrollWidth - dock.clientWidth : 0,
      }
    })
    assert.ok(
      overflow.page <= 1 && overflow.dock <= 1 && overflow.sheet <= 1,
      `overflow at ${w}: ${JSON.stringify(overflow)}`,
    )
    await click('关闭')
  }

  assert.deepEqual(errors, [])
  console.log('三路合奏、伴奏持久化、混音滑杆与窄屏布局全部通过')
} finally {
  await browser.close()
}
