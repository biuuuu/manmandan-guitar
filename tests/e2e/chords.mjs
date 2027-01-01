import { startPage, actions, unexpectedRequest } from './session.mjs'
import { screenPath } from './screenshots.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pitch, shapes } from '../../src/lib/music.ts'
import { catalog, chordNames } from '../../src/lib/chords.ts'
import { centsBetween, detect } from '../../src/lib/listening.ts'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 865 } })
const errors = []
page.setDefaultTimeout(5500)
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
page.on('request', (r) => {
  if (unexpectedRequest(r.url())) errors.push(r.url())
})
const at = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = actions(page)
const choose = (name) => click('查看 ' + name + ' 和弦')
const snap = async (name) => {
  await page.waitForTimeout(120)
  await page.screenshot({ path: screenPath(name) })
}
const noMic = async () =>
  assert.ok(await page.evaluate(() => window.tracks.every((t) => t.readyState === 'ended')))
const listen = async (label, count) => {
  await page.evaluate(() => (window.triggers = []))
  await click(label)
  await page.waitForFunction((n) => window.triggers.length >= n, count)
  const events = await page.evaluate(() => window.triggers)
  assert.equal(events.length, count, label)
  return events
}
const scheduled = []
async function verifySounds(name) {
  const ps = shapes[name],
    size = ps.length
  assert.equal(await at('.book-strings button:disabled').count(), 6 - size, name)
  for (const [label, gap] of [
    ['和弦试听', 0.038],
    ['逐弦实响', 0.72],
  ]) {
    const events = await listen(label, size)
    for (let i = 0; i < size; i++) {
      assert.ok(Math.abs(events[i].when - events[0].when - i * gap) < 0.002, name + ' ' + label)
      scheduled.push([name, ps[i], events[i].key])
    }
  }
}
async function fits(label) {
  const size = await page.evaluate(() => ({
    width: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
    bad: [
      ...document.querySelectorAll(
        'nav button,.book-actions button,.root-row button,.book-tabs button,.book-strings button,.book-practice-head,.book-practice-head button,.book-panel,.book-top,.book-pick,.strumming button,.strum-rhythm',
      ),
    ]
      .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
      .map((e) => e.textContent.slice(0, 40)),
  }))
  assert.ok(size.width >= size.scroll && !size.bad.length, label + ' ' + JSON.stringify(size))
}
try {
  await page.addInitScript(() => {
    // 只抽取每个实际播放的 Web Audio 缓冲区一次，用其波形验证音高，不依赖界面音名。
    window.triggers = []
    window.raw = []
    window.tracks = []
    // 在总音量之后旁路测量信号，防止测试只看到排程成功却漏掉了静音或输出断开。
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination && this instanceof GainNode) {
        const meter = this.context.createAnalyser()
        meter.fftSize = 2048
        connect.call(this, meter)
        const frame = new Float32Array(meter.fftSize)
        window.hasOutput = () => {
          meter.getFloatTimeDomainData(frame)
          return frame.some((v) => Math.abs(v) > 0.015)
        }
      }
      return connect.call(this, destination, ...args)
    }
    const keys = new WeakMap()
    const start = AudioBufferSourceNode.prototype.start,
      stop = AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      const b = this.buffer
      if (!keys.has(b)) {
        const index = window.raw.length
        keys.set(b, index)
        const offset = Math.ceil(b.sampleRate * 0.035)
        window.raw.push({
          rate: b.sampleRate,
          chunk: [...b.getChannelData(0).slice(offset, offset + (b.sampleRate > 64000 ? 8192 : 4096))],
        })
      }
      this.event = { when, key: keys.get(b) }
      window.triggers.push(this.event)
      start.call(this, when, ...args)
    }
    AudioBufferSourceNode.prototype.stop = function (when) {
      if (this.event) this.event.stop = when
      stop.call(this, when)
    }
    // 模拟独立输入，不碰物理麦克风。用错误音、正确音、拒绝授权和切页检查处理过程。
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.denied) throw new DOMException('Denied', 'NotAllowedError')
      const ctx = (window.fake ??= new AudioContext())
      await ctx.resume()
      const dest = ctx.createMediaStreamDestination(),
        osc = ctx.createOscillator(),
        gain = ctx.createGain()
      gain.gain.value = 0
      osc.connect(gain).connect(dest)
      osc.start()
      window.tone = (hz) => {
        osc.frequency.value = hz
        gain.gain.value = 0.1
      }
      window.tracks.push(dest.stream.getAudioTracks()[0])
      return dest.stream
    }
  })
  const pickOption = async (label, option) => {
    await page.getByRole('button', { name: new RegExp(label) }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  const selectValue = async (label) =>
    (await page.getByRole('button', { name: new RegExp(label) }).innerText()).trim()
  await startPage(page)
  await click('和弦库')
  assert.equal(await at('.book-tile').count(), 54)
  // 查阅与跟练同时出现在同一个页面上，只有一套试听、指板、六线谱和播放器。
  for (const sel of ['.book-panel', '.book-strings', '.board-card', '.score-card', '.play'])
    assert.equal(await at(sel).count(), 1)
  assert.equal(await btn('练这个和弦').count(), 0)
  await snap('chord-book')
  await click('什么是根音？')
  assert.match(await at('#root-guide').innerText(), /5 弦 空弦（A2）.*3 弦 2 品（A3）/)
  assert.match(await at('#root-guide').innerText(), /最低音是 E/)
  assert.match(await at('#root-guide').innerText(), /先用拇指拨 5 弦 空弦/)
  await snap('chord-root')
  await click('收起说明')
  assert.equal(await at('#root-guide').isVisible(), false)
  await click('全部和弦')
  await click('新手常用')
  assert.equal(await at('.book-tile').count(), 12)
  await click('横按')
  assert.equal(await at('.book-tile').count(), Object.values(catalog).filter((c) => c.barre).length)
  await pickOption('按根音筛选', 'F')
  await pickOption('按和弦类型筛选', '大三和弦')
  assert.equal(await at('.book-tile').count(), 1)
  assert.equal(await at('.book-pick strong').innerText(), 'F')
  await click('收藏 F')
  await click('重置')
  await click('我的收藏 1')
  assert.equal(await at('.book-tile').count(), 1)
  await page.reload()
  await click('和弦库')
  await click('全部和弦')
  assert.equal(await btn('取消收藏 F').count(), 1)
  const search = page.getByLabel('搜索和弦')
  await search.fill('A#')
  await search.press('Enter')
  assert.equal(await at('.book-panel h2 strong').innerText(), 'B♭')
  await click('全部和弦')
  await search.fill('CM7')
  await search.press('Enter')
  assert.equal(await at('.book-panel h2 strong').innerText(), 'Cmaj7')
  await click('全部和弦')
  await search.fill('xyz')
  await click('查看全部和弦')
  await click('取消收藏 F')
  await click('我的收藏')
  await at('.book-empty').waitFor()
  await click('查看全部和弦')
  console.log('搜索、同音异名、类型筛选和收藏重开通过')
  for (const name of chordNames) {
    await choose(name)
    assert.equal(await at('.chord-tag').innerText(), name)
    assert.equal(await at('.beat[aria-pressed=true]').getAttribute('data-beat'), '1')
    assert.equal(await at('.score-grid .chord-name').first().innerText(), name)
    const { rootName, rootNotes } = catalog[name]
    const strings = rootNotes.map((n) => n.string).sort((a, b) => a - b)
    // 对照三处标记，保证高八度根音、空弦和横按里的根音都没漏掉。
    for (const target of ['.book-panel .chord-diagram', '.book-strings', '.board-card']) {
      const marked = await at(target + ' [data-root]').evaluateAll((els) =>
        els.map((el) => Number(el.dataset.root)).sort((a, b) => a - b),
      )
      assert.deepEqual(marked, strings, name + ' ' + target)
      const start = at(target + ' [data-start]')
      assert.equal(await start.count(), 1)
      assert.equal(await start.getAttribute('data-start'), String(shapes[name][0].string))
    }
    const [rootEvent] = await listen('听根音 ' + rootName, 1)
    scheduled.push([name, rootNotes[0], rootEvent.key])
    await verifySounds(name)
    if (name === 'F') {
      await at('.book-strings button[aria-pressed=true]').nth(0).waitFor()
      await page.waitForTimeout(730)
      await snap('chord-f')
    }
  }
  const freqs = await page.evaluate(() => window.raw)
  const tones = freqs.map((b) => detect(new Float32Array(b.chunk), b.rate).hz)
  for (const [name, n, k] of scheduled) {
    const delta = Math.abs(centsBetween(tones[k], pitch(n).frequency))
    assert.ok(delta < 5, name + ' ' + n.string + ' 弦实际频率 ' + tones[k] + ' 目标 ' + pitch(n).frequency)
  }
  console.log('54 个和弦共 ' + scheduled.length + ' 次拨弦的波形、顺序、间隔和跳弦通过')
  await choose('Am')
  await click('分解和弦')
  await snap('chord-start')
  await listen('试听 3 弦 2 品，A', 1)
  await at('.position.active[data-root="3"]').waitFor()
  assert.equal(await at('.position[data-start]').getAttribute('data-start'), '5')
  await click('扫弦练习')
  assert.equal(await at('.book-page [data-start]').count(), 0)
  const down = await listen('下扫试听', 5)
  const up = await listen('上扫试听', 3)
  const keys = (events) => events.map((e) => e.key)
  assert.deepEqual(keys(up), keys(down).slice(-3).reverse())
  for (const [i, event] of down.entries()) {
    assert.ok(Math.abs(centsBetween(tones[event.key], pitch(shapes.Am[i]).frequency)) < 5)
  }
  await click('只扫正拍')
  assert.equal(await at('.strum-grid .air-stroke').count(), 4)
  await page.evaluate(() => (window.triggers = []))
  await click('第 1 拍后半拍，向上空挥')
  assert.equal(await page.evaluate(() => window.triggers.length), 0)
  await click('留空练习')
  await snap('strum')
  await page.getByRole('slider', { name: '扫弦速度' }).press('End')
  await page.evaluate(() => (window.triggers = []))
  await click('开始扫弦')
  await page.waitForFunction(() => document.querySelector('.strum-tip').textContent.includes('已循环 1 次'))
  await click('暂停扫弦')
  const bar = await page.evaluate(() =>
    window.triggers.filter((t) => t.when - window.triggers[0].when < 1.99),
  )
  const notes = bar.filter((e) => e.key < tones.length)
  const clicks = bar.filter((e) => e.key >= tones.length)
  assert.equal(clicks.length, 4)
  assert.deepEqual(keys(notes), keys([...down, ...down, ...up, ...up, ...down, ...up]))
  // 120 BPM 每半拍 250 ms。两格空挥不触弦，后续的扫弦仍然对齐原来的拍子。
  const times = [5, 0, 5, 3, 0, 3, 5, 3].flatMap((n, i) =>
    Array.from({ length: n }, (_, j) => 0.25 * i + j * 0.018),
  )
  notes.forEach((event, i) => assert.ok(Math.abs(event.when - clicks[0].when - times[i]) < 0.002))
  await click('回到第一拍')
  await click('节拍声')
  await click('开始扫弦')
  await btn('暂停扫弦').waitFor()
  await choose('D')
  assert.equal(await btn('开始扫弦').count(), 1)
  assert.equal(await page.getByRole('slider', { name: '扫弦速度' }).inputValue(), '120')
  assert.equal(await btn('节拍声').getAttribute('aria-pressed'), 'false')
  await listen('下扫试听', 4)
  await click('逐弦检查')
  await choose('Am')
  console.log('起拨提示、上下扫音高与顺序、空挥、节拍、循环和切换手形通过')
  await page.waitForFunction(() => window.hasOutput && !window.hasOutput())
  const events = await listen('试听 2 弦 1 品，C', 1)
  await page.waitForFunction(() => window.hasOutput())
  assert.ok(Math.abs(centsBetween(tones[events[0].key], 261.63)) < 5)
  await listen('逐弦实响', 5)
  await click('停止逐弦')
  assert.ok(await page.evaluate(() => window.triggers.at(-1).stop < window.triggers.at(-1).when))
  await click('真琴检查')
  await page.waitForFunction(() => !!window.tone)
  await page.evaluate(() => window.tone(164.81))
  await page.waitForTimeout(370)
  assert.equal(await at('.book-strings .verified').count(), 0)
  for (const [i, p] of shapes.Am.entries()) {
    await page.evaluate((hz) => window.tone(hz), pitch(p).frequency)
    await page.waitForFunction(
      (n) => document.querySelectorAll('.book-strings .verified').length === n,
      i + 1,
    )
  }
  await btn('再查一次').waitFor()
  await noMic()
  await snap('chord-check')
  await click('再查一次')
  await page.waitForFunction(() => window.tracks.length === 2)
  await click('逐弦实响')
  await noMic()
  await choose('C')
  await page.evaluate(() => (window.denied = true))
  await click('真琴检查')
  await page.waitForFunction(() =>
    document.querySelector('.book-instruction').textContent.includes('麦克风权限'),
  )
  await page.evaluate(() => (window.denied = false))
  await click('真琴检查')
  await page.waitForFunction(() => window.tracks.length === 3)
  await choose('F')
  await noMic()
  assert.equal(await at('nav [aria-current=page]').innerText(), '和弦')
  await click('分解和弦')
  assert.match(await at('.book-instruction').innerText(), /63231343/)
  await click('加快 5 BPM')
  await click('标记掌握')
  await snap('chord-practice')
  await choose('C')
  assert.match(await at('.book-instruction').innerText(), /53231343/)
  assert.equal(await btn('分解和弦').getAttribute('aria-pressed'), 'true')
  await choose('F')
  assert.match(await at('.bpm').innerText(), /53/)
  assert.equal(await btn('已掌握').count(), 1)
  await click('逐弦检查')
  assert.equal(await btn('标记掌握').count(), 1)
  await click('基本功练习')
  await click('和弦库')
  assert.equal(await at('nav [aria-current=page]').innerText(), '和弦')
  assert.equal(await at('.chord-tag').innerText(), 'F')
  await verifySounds('F')
  await at('.position.active[aria-label="6 弦 1 品，F2"]').waitFor()
  await at('.position.active[aria-label="5 弦 3 品，C3"]').waitFor()
  assert.equal(await at('.beat.selected').getAttribute('data-beat'), '2')
  await click('停止逐弦')
  assert.equal(await at('.beat.selected').getAttribute('data-beat'), '1')
  await click('双手指法')
  assert.match(await at('.hands').innerText(), /横按 6–1 弦 1 品/)
  // 从跟谱播放直接切到试听，确认旧播放器的清理流程没有把新音符一并停止。
  await click('播放')
  await btn('暂停').waitFor()
  await listen('逐弦实响', 6)
  await btn('播放').waitFor()
  await at('.position.active[aria-label="5 弦 3 品，C3"]').waitFor()
  await page.waitForFunction(() => window.hasOutput())
  assert.ok(await page.evaluate(() => window.triggers.every((t) => t.stop === undefined)))
  await click('停止逐弦')
  await click('播放')
  await btn('暂停').waitFor()
  await choose('C')
  await btn('播放').waitFor()
  assert.equal(await at('.chord-tag').innerText(), 'C')
  await click('和弦转换')
  assert.equal(await at('nav [aria-current=page]').innerText(), '和弦')
  assert.equal(await selectValue('第一个和弦'), 'C')
  assert.notEqual(await selectValue('第二个和弦'), 'C')
  // 转换时仍能使用目录。点到第二个和弦就交换，首尾不允许相同。
  await pickOption('第二个和弦', 'Am')
  await choose('Am')
  assert.equal(await selectValue('第一个和弦'), 'Am')
  assert.equal(await selectValue('第二个和弦'), 'C')
  assert.deepEqual(await at('.change-root').allTextContents(), ['根音 A', '根音 C'])
  await click('交换顺序')
  assert.deepEqual(await at('.change-root').allTextContents(), ['根音 C', '根音 A'])
  assert.equal(await selectValue('第一个和弦'), 'C')
  assert.equal(await selectValue('第二个和弦'), 'Am')
  await pickOption('第一个和弦', 'G')
  assert.equal(await at('.quick-choice[aria-pressed=true]').innerText(), 'G')
  await click('开始转换')
  await btn('暂停转换').waitFor()
  await click('分解和弦')
  assert.equal(await at('.chord-tag').innerText(), 'G')
  assert.equal(await btn('播放').count(), 1)
  await click('逐弦检查')
  await choose('D')
  assert.equal(await at('.position.muted:disabled').count(), 2)
  await verifySounds('D')
  await click('练习设置')
  await page.getByRole('slider', { name: '练习音量' }).press('Home')
  await click('关闭')
  assert.ok(await page.evaluate(() => window.triggers.at(-1).stop < window.triggers.at(-1).when))
  assert.match(await at('.book-instruction').innerText(), /当前静音/)
  await click('练习设置')
  await page.getByRole('slider', { name: '练习音量' }).press('End')
  await click('关闭')
  assert.doesNotMatch(await at('.book-instruction').innerText(), /当前静音/)
  console.log('单根试听、模拟麦克风逐弦检查、权限、切换与取消、练习和转换联动通过')
  await click('和弦库')
  // 上一版有两个独立字段，分别模拟从和弦库退出、从专项和弦练习退出。
  for (const [part, expected] of [
    [0, 'G7'],
    [1, 'Dm'],
    [2, 'Em'],
  ]) {
    await page.evaluate((part) => {
      const key = 'manmandan:practice:v1'
      const data = JSON.parse(localStorage.getItem(key))
      delete data.study.chordMode
      Object.assign(data.study, {
        part,
        bookChord: 'G7',
        chord: 'Dm',
        first: 'Em',
        second: 'B7',
        beats: 8,
        favorites: ['F'],
        pattern: true,
      })
      data.tempos.switch = 67
      localStorage.setItem(key, JSON.stringify(data))
    }, part)
    await page.reload()
    await click('和弦库')
    assert.equal(await at('.chord-tag').innerText(), expected)
    if (part === 2) {
      assert.equal(await btn('和弦转换').getAttribute('aria-pressed'), 'true')
      assert.equal(await selectValue('第一个和弦'), 'Em')
      assert.equal(await selectValue('第二个和弦'), 'B7')
      assert.equal(await selectValue('换和弦拍数'), '8')
      assert.equal(await page.getByRole('slider', { name: '转换速度' }).inputValue(), '67')
      await click('分解和弦')
    }
    assert.equal(await btn('分解和弦').getAttribute('aria-pressed'), 'true')
    await click('全部和弦')
    assert.equal(await btn('取消收藏 F').count(), 1)
    await click('收起目录')
    await choose('F')
    assert.equal(await btn('已掌握').count(), 1)
    assert.match(await at('.bpm').innerText(), /53/)
  }
  await click('逐弦检查')
  await choose('Am')
  console.log('原有和弦选择、收藏、练法、掌握进度与速度迁移通过')
  for (const width of [
    320, 360, 375, 390, 430, 540, 672, 676, 736, 768, 870, 871, 900, 901, 931, 990, 991, 1024, 1121, 1200,
    1261, 1366,
  ]) {
    await page.setViewportSize({ width, height: 844 })
    await fits('和弦库')
    if (width <= 675 && (await btn('进入和弦练习').isVisible())) await click('进入和弦练习')
    if (width <= 900) {
      await click('Am')
      if (width === 390) await snap('chord-mobile')
      await click('全部和弦')
      await fits('展开和弦库')
      if (width === 390) {
        await snap('chord-mobile-list')
        await search.fill('F#m7')
        assert.equal(await at('.chord-tag').innerText(), 'Am')
        await click('关闭')
        assert.equal(await at('.chord-tag').innerText(), 'Am')
        await click('全部和弦')
      }
    }
    await choose('F#m7')
    assert.equal(await at('.chord-tag').innerText(), 'F#m7')
    await fits('和弦练习')
    await click('什么是根音？')
    assert.match(await at('#root-guide').innerText(), /根音是 F♯/)
    await fits('升号根音的说明')
    await click('收起说明')
    if (width <= 900) {
      await btn('全部和弦').waitFor()
      if (width === 390) {
        await snap('chord-mobile-detail')
        await listen('逐弦实响', 6)
      }
      await click('D')
      assert.equal(await at('.chord-tag').innerText(), 'D')
    } else {
      const play = await at('.play').boundingBox()
      assert.ok(play.y + play.height <= 844, '播放按钮应位于首屏 ' + width)
    }
    await click('扫弦练习')
    await fits('扫弦练习')
    const boxes = await at('.strum-grid button').evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().height),
    )
    assert.equal(new Set(boxes).size, 1)
    if (width === 390) await snap('strum-mobile')
    await click('逐弦检查')
  }
  for (const width of [320, 375, 390, 680, 736, 870, 931, 1366]) {
    await page.setViewportSize({ width, height: 844 })
    await click('基本功练习')
    await click('和弦库')
    assert.equal(await at('.chord-tag').innerText(), 'F#m7')
    await fits('和弦练习')
    await click('和弦转换')
    await pickOption('第二个和弦', 'Cmaj7')
    await fits('长和弦名和转换')
    await click('逐弦检查')
    await click('指板探索')
    assert.equal(await btn('常用和弦').count(), 0)
    assert.equal(await at('[data-root]').count(), 0)
    assert.equal(await at('.explore > .tabs button').count(), 3)
    await fits('指板探索')
  }
  assert.deepEqual(errors, [])
  console.log('和弦库 22 档屏幕宽度、转换练习与精简后的指板自适应、无外部请求通过')
} finally {
  await browser.close()
}
