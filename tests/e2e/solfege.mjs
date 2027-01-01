import { startPage, actions, unexpectedRequest } from './session.mjs'
import { screenPath } from './screenshots.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { degrees, scaleLesson, ranges, directions } from '../../src/lib/solfege.ts'
import { detect, nearestNote, locations } from '../../src/lib/listening.ts'
import { loc, pitch } from '../../src/lib/music.ts'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 865 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
page.on('request', (r) => {
  if (unexpectedRequest(r.url())) errors.push(r.url())
})
page.setDefaultTimeout(5800)
const at = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = actions(page)
const snap = async (name) => {
  await page.waitForTimeout(140)
  await page.screenshot({ fullPage: true, path: screenPath(name) })
}
const clearSounds = () => page.evaluate(() => (window.events = []))
const played = async () =>
  (await page.evaluate(() => window.events)).map(({ when, samples, rate }) => ({
    when,
    ...nearestNote(detect(Float32Array.from(samples), rate).hz),
  }))
const noTracks = async () =>
  assert.ok(await page.evaluate(() => window.tracks.every((t) => t.readyState === 'ended')))
const chooseAnswer = async () => {
  const letter = await at('.sol-prompt strong').innerText()
  const d = degrees.find((v) => v.name === letter)
  await click(d.syllable)
  await at('.sol-answer p.correct').waitFor()
  assert.match(await at('.sol-answer p').innerText(), new RegExp(d.full))
}
async function fits(label) {
  const result = await page.evaluate(() => {
    const over = [
      ...document.querySelectorAll(
        'nav button, .sol-menu button, .sol-ladder button, .sol-choices button, .sol-stage .tabs button, .sol-controls, .sol-tab-head, .board-card .card-heading, .site-row',
      ),
    ].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
    return {
      w: innerWidth,
      all: document.documentElement.scrollWidth,
      over: over.map((v) => v.textContent.slice(0, 25)),
    }
  })
  assert.ok(result.all <= result.w && !result.over.length, label + ' ' + JSON.stringify(result))
}
try {
  await page.addInitScript(() => {
    // 从真实的示范缓冲区提取一小段波形，独立验证听辨题给出的答案。
    window.events = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...rest) {
      const b = this.buffer
      if (b.duration > 0.2) {
        const offset = Math.ceil(b.sampleRate * 0.04)
        window.events.push({
          when,
          samples: [...b.getChannelData(0).slice(offset, offset + 4096)],
          rate: b.sampleRate,
        })
      }
      return start.call(this, when, ...rest)
    }
    // 用虚拟媒体流模拟偏音、正确音和拒绝权限。没有申请实体麦克风。
    window.tracks = []
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.deny) throw new DOMException('denied', 'NotAllowedError')
      const ctx = (window.ctx ??= new AudioContext())
      await ctx.resume()
      const dest = ctx.createMediaStreamDestination()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      gain.gain.value = 0
      osc.connect(gain).connect(dest)
      osc.start()
      window.playHz = (frequency) => {
        osc.frequency.value = frequency
        gain.gain.value = 0.1
      }
      window.tracks.push(dest.stream.getAudioTracks()[0])
      return dest.stream
    }
  })
  await startPage(page)
  await click('唱名')
  assert.equal(await at('.position.active').innerText(), 'Do')
  await click('指板探索')
  await click('唱名')
  assert.equal(await at('.position').count(), 36)
  for (const [i, txt] of (await at('.position').allTextContents()).entries()) {
    assert.equal(txt, pitch({ string: Math.floor(i / 6) + 1, fret: i % 6 }).syllable)
  }
  await snap('syllables')
  await click('和弦库')
  await click('查看 Bb 和弦')
  assert.equal(await at('.position[data-start]').innerText(), '♭Si')
  await click('唱名练习')
  assert.equal(await at('.sol-menu button').count(), 6)
  assert.deepEqual(
    await at('.sol-stem b').allTextContents(),
    degrees.map((d) => d.syllable),
  )
  await snap('solfege')
  assert.equal(await at('.sol-tab .staff').count(), 2)
  assert.ok((await at('.sol-tab .beat-label').first().boundingBox()).y + 14 < 865)
  // 每一列都从实际显示的品号及其所在线读取，验证谱面包括回程的重复音。
  for (const range of ranges) {
    await click(range)
    for (const direction of directions) {
      await click(direction)
      const positions = scaleLesson(range, direction).steps.map((s) => s.notes[0])
      const actual = await at('.sol-tab .beat').evaluateAll((nodes) =>
        nodes.map((el) => {
          const number = el.querySelector('.tab-number')
          return [
            Number(number.style.getPropertyValue('--string')),
            Number(number.textContent),
            el.querySelector('.beat-label').textContent,
          ]
        }),
      )
      assert.deepEqual(
        actual,
        positions.map((p) => [p.string, p.fret, pitch(p).syllable]),
        range + direction,
      )
      const idx = positions.length - 1
      await at('.sol-tab .beat').nth(idx).click()
      assert.equal(await at('.sol-tab .beat.selected').getAttribute('data-beat'), String(idx + 1))
      assert.equal(await at('.position.active').innerText(), pitch(positions[idx]).syllable)
      assert.equal(await at('.sol-current .sol-pitch').innerText(), pitch(positions[idx]).full)
      assert.equal(await at('.sol-current small').innerText(), `${idx + 1} / ${positions.length}`)
    }
  }
  await click('往返')
  await at('.sol-tab [data-beat="14"]').click()
  assert.equal(await at('.sol-ladder [aria-pressed=true] b').innerText(), 'Re')
  assert.equal(await at('.position.active').getAttribute('aria-label'), '4 弦 空弦，D3，Re')
  await click('上一个音')
  assert.equal(await at('.sol-tab .beat.selected').getAttribute('data-beat'), '13')
  await page.keyboard.press('ArrowRight')
  assert.equal(await at('.sol-tab .beat.selected').getAttribute('data-beat'), '14')
  await click('下一个音')
  assert.equal(await at('.sol-tab .beat.selected').getAttribute('data-beat'), '15')
  await click('隐藏唱名')
  assert.deepEqual((await at('.beat-label').allTextContents()).slice(0, 4), ['1', '2', '3', '4'])
  await click('显示唱名')
  await click('随谱打拍')
  assert.equal(await btn('随谱打拍').getAttribute('aria-pressed'), 'true')
  await click('随谱打拍')
  await click('怎么看谱')
  assert.match(await at('[role="dialog"]').innerText(), /谱线下方标着唱名/)
  await page.keyboard.press('Escape')
  await click('上行')
  console.log('12 组音阶谱逐列核对、唱名与指板联动、回程定位、快捷键和打拍开关通过')
  await click('试听 Mi，E3，4 弦 2 品')
  assert.equal(await at('.position.active').innerText(), 'Mi')
  assert.equal(await at('.sol-tab .beat.selected').getAttribute('data-beat'), '3')
  await click('5 弦 3 品，C3，Do')
  assert.equal(await at('.sol-tab .beat.selected').getAttribute('data-beat'), '1')
  await click('下行')
  assert.equal(
    await at('.sol-ladder [aria-pressed=true]').getAttribute('aria-label'),
    '试听 Do，C4，2 弦 1 品',
  )
  await click('三个音')
  await click('往返')
  await page.getByRole('slider', { name: '音阶速度' }).press('End')
  await clearSounds()
  await click('播放音阶')
  await page.waitForFunction(() => document.querySelector('.sol-tab .selected')?.dataset.beat === '2')
  assert.equal(await at('.sol-tab .selected .beat-label').innerText(), 'Re')
  await page.waitForFunction(() => window.events.length === 5)
  const scale = await played()
  assert.deepEqual(
    scale.map((e) => e.full),
    ['C3', 'D3', 'E3', 'D3', 'C3'],
  )
  assert.ok(scale.every((e, i) => Math.abs(e.when - scale[0].when - i * 0.5) < 0.002))
  await click('跳进')
  await btn('播放音阶').waitFor()
  await click('上行')
  await click('弹对再走')
  await page.waitForFunction(() => !!window.playHz)
  for (const [i, d] of degrees.slice(0, 3).entries()) {
    await page.evaluate((n) => window.playHz(n), d.frequency)
    if (i < 2)
      await page.waitForFunction(
        (s) => document.querySelector('.sol-ladder [aria-pressed=true] b').textContent === s,
        degrees[i + 1].syllable,
      )
  }
  await btn('再练一遍').waitFor()
  await noTracks()
  console.log('36 个指板唱名、降号和弦、音阶方向、波形、时值与模拟真琴通过')
  await click('看音认唱名')
  await click('五个音')
  assert.equal(await at('.sol-choices button').count(), 5)
  const q = await at('.sol-prompt strong').innerText()
  await click(q === 'C' ? 'Re' : 'Do')
  assert.match(await at('.sol-answer p').innerText(), /再试/)
  for (let i = 0; i < 8; i++) {
    await chooseAnswer()
    await click(i === 7 ? '本轮结果' : '下一题')
  }
  assert.match(await at('.sol-report p').innerText(), /7 \/ 8/)
  await click('重练错题')
  assert.equal(await at('.sol-prompt strong').innerText(), q)
  await chooseAnswer()
  await click('本轮结果')
  assert.match(await at('.sol-report p').innerText(), /1 \/ 1/)
  await click('再来一轮')
  await click('看简谱')
  assert.equal(await at('.sol-prompt .numbered').count(), 1)
  await click('看指板')
  const masked = at('.sol-quiz .position.active')
  assert.equal(await masked.innerText(), '?')
  assert.equal(await masked.getAttribute('title'), await masked.getAttribute('aria-label'))
  await click('看答案')
  assert.notEqual(await masked.innerText(), '?')
  await click('完整音阶')
  await click('指板找音')
  await snap('solfege-find')
  let same = false
  for (let i = 0; i < 8; i++) {
    const text = await at('.sol-prompt span').innerText()
    const d = degrees.find((n) => n.full === text)
    const possible = locations(d.midi)
    if (possible.length > 1) same = true
    if (d.name === 'C') {
      await click(loc(d.i === 0 ? degrees[7].pos : degrees[0].pos))
      assert.match(await at('.sol-answer p').innerText(), /八度/)
    }
    await click(loc(possible.at(-1)))
    await at('.sol-answer p.correct').waitFor()
    if (i < 7) await click('下一题')
  }
  assert.ok(same)
  console.log('认读三种题型、错题重练、隐藏答案、同音异弦与跨八度找音通过')
  for (const mode of ['听音辨唱名', '听音记忆']) {
    await click(mode)
    const memory = mode === '听音记忆'
    if (memory) await click('记 4 个')
    assert.ok(await btn('Re').isDisabled())
    await clearSounds()
    await click('播放题目')
    await page.waitForFunction(() => !document.querySelector('.sol-choices button').disabled)
    const answer = await played()
    assert.equal(answer.length, memory ? 4 : 1)
    if (memory) {
      assert.ok(answer.every((e, i) => Math.abs(e.when - answer[0].when - 0.67 * i) < 0.002))
      await snap('solfege-listen')
      await click(answer[0].syllable === 'Re' ? 'Mi' : 'Re')
      for (const note of answer.slice(1)) await click(note.syllable)
      assert.match(await at('.sol-answer p').innerText(), /第 1 个音/)
      await click('清空本次作答')
    }
    for (const note of answer) await click(note.syllable)
    await at('.sol-answer p.correct').waitFor()
    assert.equal(await at('.sol-slots .done').count(), answer.length)
  }
  await click('跟唱校音')
  await click('听示范')
  await click('开始跟唱')
  await page.waitForFunction(() => window.tracks.length === 2)
  const name = await at('.sol-prompt span').innerText()
  const hz = degrees.find((d) => d.full === name).frequency
  await page.evaluate((hz) => window.playHz(hz), hz * 1.12)
  await page.waitForTimeout(470)
  assert.equal(await at('.sol-answer p.correct').count(), 0)
  await page.evaluate((hz) => window.playHz(hz), hz * 2)
  await at('.sol-answer p.correct').waitFor()
  await noTracks()
  await click('下一题')
  await page.evaluate(() => (window.deny = true))
  await click('开始跟唱')
  await page.waitForFunction(() => document.querySelector('.sol-voice p').textContent.includes('权限'))
  await page.evaluate(() => (window.deny = false))
  await click('开始跟唱')
  await page.waitForFunction(() => window.tracks.length === 3)
  await click('练习设置')
  await noTracks()
  await click('关闭')
  const record = await at('.sol-record').innerText()
  await page.reload()
  await click('唱名练习')
  assert.equal(await at('.sol-record').innerText(), record)
  assert.equal(await btn('跟唱校音').getAttribute('aria-pressed'), 'true')
  console.log('听辨与四音记忆实际声音判题、模拟跟唱跨八度、拒绝授权、关闭收音和进度重开通过')
  await click('音阶跟练')
  await page.getByRole('slider', { name: '音阶速度' }).press('Home')
  await page.getByRole('slider', { name: '音阶速度' }).press('PageUp')
  const widths = [
    320, 360, 375, 390, 430, 515, 600, 640, 641, 675, 676, 736, 768, 801, 871, 900, 930, 960, 961, 991, 1024,
    1121, 1280, 1316, 1366, 1451, 1540,
  ]
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 844 })
    await fits('音阶')
    // 手机通过选择面板切换练习，桌面保留一行六项。
    if (w <= 675) await click('切换唱名练习')
    const rows = await at('.sol-menu button').evaluateAll((buttons) =>
      buttons.filter((button) => button.offsetHeight >= 44).map((button) => button.offsetTop),
    )
    assert.equal(rows.length, 6)
    assert.equal(new Set(rows).size, w <= 675 ? 6 : 1)
    if (w <= 675) await click('关闭')
    if (w === 390) {
      await snap('solfege-phone')
      await click('看六线谱')
      assert.ok(await at('.sol-tab').evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight + 1))
    }
    await click('往返')
    assert.equal(await at('.sol-tab .beat').count(), 15)
    await fits('往返谱')
    await click('上行')
    if (w <= 675) await click('切换唱名练习')
    await click('听音记忆')
    if (w <= 675) await click('切换唱名练习')
    assert.equal(await at('.sol-menu [aria-pressed=true]').getAttribute('aria-label'), '听音记忆')
    await fits('记忆')
    await click('音阶跟练')
  }
  assert.deepEqual(errors, [])
  console.log(`唱名练习 ${widths.length} 种屏幕宽度与外部请求检查通过`)
} finally {
  await browser.close()
}
