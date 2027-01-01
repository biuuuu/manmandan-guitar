import { startPage, actions, resize, unexpectedRequest } from './session.mjs'
import { screenPath } from './screenshots.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { directions, ranges, scaleLesson } from '../../src/lib/solfege.ts'
import { pitch } from '../../src/lib/music.ts'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 865 } })
page.setDefaultTimeout(6000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  if (unexpectedRequest(req.url())) errors.push(req.url())
})
const at = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = actions(page)
const pick = async (i) => {
  await at('.choose-course').click()
  await at('.lesson:visible')
    .nth(i - 1)
    .click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
}
const mode = () => at('.score-card').getAttribute('data-notation')
const selected = () => at('.beat.selected').getAttribute('data-beat')
const size = async (width) => {
  await resize(page, width)
  // 同一个 /chords 在手机上是目录，从当前和弦进入练习后才有谱面。
  if (await at('.phone-mode[data-page="chords"]').count()) await click('进入和弦练习')
  await at('.score-card').waitFor()
}
const snap = async (name, selector = '.score-card') => {
  await page.mouse.move(1, 1)
  await page.waitForTimeout(180)
  await at(selector).screenshot({ path: screenPath('tab-' + name) })
}

// 单看整个页面的滚动宽度会漏掉卡片内的遮挡，额外检查按钮交叠和每段符杠的落点。
async function checkSizes(label) {
  for (const w of [
    320, 360, 390, 520, 675, 676, 768, 900, 901, 980, 991, 1090, 1200, 1211, 1280, 1366, 1440, 1600,
  ]) {
    await size(w)
    const failures = await page.evaluate(() => {
      const bad = []
      const card = document.querySelector('.score-card')
      const buttons = [...card.querySelectorAll('button:not(.beat)')].filter((b) => b.offsetWidth)
      if (document.documentElement.scrollWidth > innerWidth || card.scrollWidth > card.clientWidth + 2)
        bad.push('溢出')
      for (const [i, a] of buttons.entries()) {
        const r = a.getBoundingClientRect()
        for (const b of buttons.slice(i + 1)) {
          const s = b.getBoundingClientRect()
          if (
            Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 &&
            Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1
          )
            bad.push([a.ariaLabel || a.textContent, b.ariaLabel || b.textContent])
        }
      }
      for (const beam of card.querySelectorAll('.tab-beam')) {
        const end = beam.parentElement.nextElementSibling.querySelector('.rhythm-stem')
        if (Math.abs(end.getBoundingClientRect().right - beam.getBoundingClientRect().right) > 1)
          bad.push('符杠')
      }
      for (const mark of card.querySelectorAll('.tab-number')) {
        const r = mark.getBoundingClientRect()
        const staff = mark.closest('.staff').getBoundingClientRect()
        if (r.left < staff.left - 1 || r.right > staff.right + 1) bad.push('品号')
      }
      return bad
    })
    if (failures.length) errors.push([label, w, failures])
  }
  await size(1366)
}
try {
  await page.addInitScript(() => {
    // 直接检查音源启动时间，切换谱面不能让已排好的音提前、重复或从头播放。
    window.notes = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...rest) {
      if (this.buffer.duration > 0.2) window.notes.push(when)
      return start.call(this, when, ...rest)
    }
  })
  await startPage(page)
  assert.equal(await mode(), '入门')
  await pick(4)
  await at('[data-beat="3"]').click()
  await click('进阶')
  assert.equal(await selected(), '3')
  assert.equal(await at('.tab-beam').count(), 4)
  assert.equal(await at('.beat-label').count(), 0)
  await click('显示拍数')
  assert.deepEqual(await at('.beat-label').allTextContents(), ['1', '&', '2', '&', '3', '&', '4', '&'])
  await snap('rhythm')
  await page.evaluate(() => (window.notes = []))
  await click('播放')
  await at('.selected[data-beat="4"]').waitFor()
  await click('入门')
  await at('.selected[data-beat="5"]').waitFor()
  await click('进阶')
  await at('.selected[data-beat="6"]').waitFor()
  await click('暂停')
  const events = await page.evaluate(() => window.notes)
  assert.equal(events.length, 4)
  for (let i = 1; i < events.length; i++) assert.ok(Math.abs(events[i] - events[i - 1] - 30 / 52) < 0.004)
  await page.reload()
  assert.equal(await mode(), '进阶')
  assert.equal(await at('.beat-label').count(), 8)
  await click('怎么看谱')
  assert.equal(await at('[role="dialog"] .rhythm-key>div').count(), 8)
  await snap('key', '[role="dialog"]')
  await page.keyboard.press('Escape')
  await pick(5)
  await click('和弦 × 谱')
  assert.deepEqual(await at('.chord-name').allTextContents(), ['Am', 'C'])
  assert.equal(await at('.tab-number').count(), 16)
  assert.ok((await at('.tab-number').allTextContents()).every((s) => s === '×'))
  await at('[data-beat="9"]').click()
  await snap('crosses')
  await checkSizes('和弦伴奏')
  await click('进阶')
  assert.equal(await selected(), '9')
  assert.equal(await at('.selected .tab-number').innerText(), '3')
  await click('和弦 × 谱')
  await pick(7)
  assert.equal(await mode(), '进阶')
  assert.equal(await btn('和弦 × 谱').count(), 0)
  assert.equal(await at('[data-beat="1"] .tab-number').count(), 2)
  await click('和弦库')
  await click('查看 D 和弦')
  assert.equal(await mode(), '和弦 × 谱')
  await click('进阶')
  assert.equal(await at('.tab-tie').count(), 1)
  await at('[data-duration="8"]').click()
  assert.equal(await selected(), '4')
  assert.match(await at('.rhythm-readout').innerText(), /共 5 拍/)
  await snap('tie')
  await size(320)
  await snap('tie-mobile')
  await size(1366)
  await page.evaluate(() => (window.notes = []))
  await click('播放')
  await at('.selected[data-beat="5"]').waitFor()
  await click('暂停')
  assert.equal(await page.evaluate(() => window.notes.length), 1)
  assert.match(await at('.rhythm-readout').innerText(), /不再拨弦/)
  await click('分解和弦')
  await checkSizes('和弦库')
  await click('入门')
  await checkSizes('和弦库入门')
  await click('练习曲库')
  await at('.song-option').nth(1).click()
  await click('下一句')
  await click('循环这两小节')
  await at('[data-beat="97"]').click()
  await click('进阶')
  assert.equal(await selected(), '97')
  assert.equal(await at('.tab-dot').count(), 1)
  assert.equal(await at('.tab-flag').count(), 1)
  assert.equal(await at('.rhythm-stem.half').count(), 1)
  await click('入门')
  assert.equal(await selected(), '97')
  await click('进阶')
  await click('取消单句循环')
  assert.equal(await btn('循环播放').getAttribute('aria-pressed'), 'false')
  await at('[data-beat="1"]').click()
  await snap('dotted')
  await checkSizes('练习曲库')
  await click('基本功练习')
  assert.equal(await mode(), '进阶')
  await click('我的片段')
  await click('＋5 弦')
  await click('2 弦 1 品，C4')
  assert.equal(await at('.tab-number').count(), 2)
  assert.equal(await at('.tab-flag').count(), 1)
  await click('2 弦 3 品，D4')
  assert.equal(await at('.tab-flag').count(), 0)
  assert.equal(await at('.tab-beam').count(), 1)
  await click('隐藏拍数')
  await click('唱名练习')
  assert.equal(await mode(), '进阶')
  assert.equal(await at('.sol-tab .beat-label').count(), 0)
  await click('显示唱名')
  for (const range of ranges) {
    await click(range)
    for (const direction of directions) {
      await click(direction)
      const expected = scaleLesson(range, direction).steps.map(({ notes: [p] }) => [
        p.string,
        p.fret,
        pitch(p).syllable,
      ])
      assert.deepEqual(
        await at('.sol-tab .beat').evaluateAll((els) =>
          els.map((e) => [
            +e.querySelector('.tab-mark').dataset.string,
            +e.querySelector('.tab-number').textContent,
            e.querySelector('.beat-label').textContent,
          ]),
        ),
        expected,
      )
    }
  }
  await click('往返')
  await at('[data-beat="14"]').click()
  await click('入门')
  assert.equal(await selected(), '14')
  await click('进阶')
  assert.equal(await selected(), '14')
  await checkSizes('唱名跟练')
  await size(390)
  await snap('solfege-mobile')
  assert.deepEqual(errors, [])
  console.log('六个练习入口、切谱连续播放、延音、× 谱、时值与拍数、唱名及 18 档宽度通过')
} finally {
  await browser.close()
}
