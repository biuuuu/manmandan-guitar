import { startPage, actions, unexpectedRequest } from './session.mjs'
import { screenPath } from './screenshots.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 875 } })
const errors = []
page.setDefaultTimeout(5500)
page.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e.message)
})
page.on('request', (r) => {
  if (unexpectedRequest(r.url())) errors.push(r.url())
})
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = actions(page)
const at = (s) => page.locator(s)
const wait = (s) => page.waitForSelector(s)
const shot = async (name) => {
  await page.waitForTimeout(100)
  await page.screenshot({ path: screenPath(name), fullPage: true })
}
const tone = (hz) => page.evaluate((hz) => window.tone(hz), hz)
const ended = async () =>
  assert.ok(
    await page.evaluate(() =>
      window.streams.every((s) => s.getTracks().every((t) => t.readyState === 'ended')),
    ),
  )
const sizes = async (label) => {
  const info = await page.evaluate(() => ({
    w: innerWidth,
    total: document.documentElement.scrollWidth,
    out: [...document.querySelectorAll('button,section,svg,.reading,select')]
      .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
      .map((e) => [e.className, e.textContent.slice(0, 15)]),
  }))
  assert.ok(info.total <= info.w, label + JSON.stringify(info))
}
try {
  // 返回只含测试振荡器的媒体流。浏览器无权访问物理麦克风，也没有把模拟输入连接到扬声器。
  await page.addInitScript(() => {
    window.streams = []
    window.notes = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      window.notes.push({ when, long: this.buffer.duration > 1 })
      start.call(this, when, ...args)
    }
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.fail) throw new DOMException('Denied', 'NotAllowedError')
      const ctx = (window.fake ??= new AudioContext())
      await ctx.resume()
      const dest = ctx.createMediaStreamDestination()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      gain.gain.value = 0
      osc.connect(gain).connect(dest)
      osc.start()
      window.streams.push(dest.stream)
      window.tone = (hz) => {
        osc.frequency.value = hz || 440
        gain.gain.value = hz ? 0.15 : 0
      }
      if (window.delay) await new Promise((resolve) => (window.resolveMic = resolve))
      return dest.stream
    }
  })
  await startPage(page)
  await page.evaluate(() => {
    const key = 'manmandan:practice:v1'
    const data = JSON.parse(localStorage.getItem(key))
    delete data.study
    data.done = ['first']
    data.metronome = { bpm: 61, meter: '4/4', division: 1, accent: true }
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.reload()
  await wait('.mark.learned')
  await click('双手指法')
  await wait('[data-finger="left-1"][data-state=active]')
  assert.match(await at('.hands').innerText(), /食指\s*2 弦 1 品/)
  await wait('[data-finger="right-m"][data-state=active]')
  await click('下一个音')
  await wait('[data-finger="left-3"][data-state=active]')
  await shot('hands')
  await click('练习曲库')
  await at('.song-option').first().click()
  await shot('library')
  await click('下一个音')
  await wait('.selected[data-beat="25"]')
  await click('上一个音')
  await wait('.selected[data-beat="1"]')
  await click('下一句')
  await click('循环这两小节')
  await at('.layer-strip button').nth(2).click()
  assert.match(await at('.phrase-controls').innerText(), /3–4/)
  assert.equal(await at('.position.active').count(), 2)
  await click('双手指法')
  await wait('[data-finger="right-p"][data-state=active]')
  await click('下一个音')
  await wait('[data-finger="left-1"][data-state=held]')
  await wait('[data-finger="right-i"][data-state=active]')
  await click('双手指法')
  await click('标记掌握')
  await click('加快 5 BPM')
  await click('取消单句循环')
  await at('.layer-strip button').first().click()
  await click('上一句')
  await click('弹对再走')
  await wait('.listen-mode [role=status]')
  await page.waitForFunction(() => !!window.tone)
  await tone(329.63)
  await page.waitForTimeout(330)
  await wait('.selected[data-beat="1"]')
  await tone(261.63)
  await wait('.selected[data-beat="25"]')
  await page.waitForTimeout(370)
  await wait('.selected[data-beat="25"]')
  await tone(0)
  await page.waitForTimeout(260)
  await tone(261.63)
  await wait('.selected[data-beat="49"]')
  await shot('follow')
  await click('播放')
  await ended()
  await click('暂停')
  await click('下一句')
  await click('循环这两小节')
  await click('调节速度')
  await page.getByRole('slider', { name: '速度' }).press('End')
  await page.keyboard.press('Escape')
  await page.evaluate(() => (window.notes = []))
  await click('播放')
  await page.waitForFunction(() => window.notes.length >= 9)
  await click('暂停')
  assert.match(await at('.phrase-controls').innerText(), /3–4/)
  assert.ok(
    await page.evaluate(() => Math.abs(window.notes[1].when - window.notes[0].when - 60 / 140) < 0.004),
  )
  await click('取消单句循环')
  await at('.beat').last().click()
  await click('播放')
  await page.waitForFunction(() => document.querySelector('.phrase-controls').innerText.includes('5–6'))
  await click('练习设置')
  await click('关闭')
  await wait('.play[aria-label=播放]')
  await page.reload()
  await click('练习曲库')
  assert.match(await at('.song-option').first().innerText(), /已掌握 1 层/)
  await at('.song-option').first().click()
  assert.match(await at('.bpm').innerText(), /140/)
  for (let i = 0; i < 3; i++) {
    await click('返回曲库')
    await at('.song-option').nth(i).click()
    for (let j = 0; j < 3; j++) {
      await at('.layer-strip button').nth(j).click()
      assert.ok((await at('.beat').count()) >= 6)
    }
  }
  console.log('旧进度升级、双手同步、三层切换、逐句循环、整曲翻页和重复音等待通过')

  await click('返回曲库')
  await at('.song-option').nth(1).click()
  const pageLength = (n) =>
    page
      .getByRole('group', { name: '每页显示小节数' })
      .getByRole('button', { name: n + ' 小节', exact: true })
  const expectBars = async (range, count) => {
    assert.match(await at('.phrase-controls').innerText(), new RegExp('第 ' + range + ' 小节'))
    assert.equal(await at('.score-grid .bar').count(), count)
  }
  assert.equal(await pageLength(2).getAttribute('aria-pressed'), 'true')
  await pageLength(4).click()
  await expectBars('1–4', 4)
  await click('下一句')
  await expectBars('5–8', 4)
  await click('上一句')
  await pageLength(6).click()
  await expectBars('1–6', 6)
  await click('下一句')
  await expectBars('7–8', 2)
  assert.ok(await btn('下一句').isDisabled())
  await btn('循环这两小节').waitFor()

  // 选中全曲第 5 小节第 2 拍（409 格）时缩短循环。它还是同一个音，在新一页的第 25 格。
  await click('上一句')
  await click('循环这 6 小节')
  await at('[data-beat="409"]').click()
  const selectedNote = await at('.position.active').getAttribute('aria-label')
  await pageLength(2).click()
  await expectBars('5–6', 2)
  await wait('.selected[data-beat="25"]')
  assert.equal(await at('.position.active').getAttribute('aria-label'), selectedNote)
  await click('循环播放')
  await click('关闭循环')

  // 整曲播放到第 5 小节时放大视野，仍应继续向前播放。
  await at('[data-beat="49"]').click()
  await click('播放')
  await btn('暂停').waitFor()
  await pageLength(6).click()
  await expectBars('1–6', 6)
  await wait('.selected[data-beat="457"]')
  await click('暂停')
  await page.reload()
  await wait('.song-desk')
  assert.equal(await pageLength(6).getAttribute('aria-pressed'), 'true')
  await expectBars('1–6', 6)
  await click('进阶')
  await expectBars('1–6', 6)
  await page.setViewportSize({ width: 320, height: 844 })
  await sizes('6 小节进阶谱')
  // 等待 ResizeObserver 完成桌面双列到手机单列的重排，避免读取刚卸载的小节。
  await page.waitForFunction(() => {
    const bars = [...document.querySelectorAll('.score-grid .bar')]
    return (
      bars.length === 6 &&
      bars.every((bar, i) => !i || bar.getBoundingClientRect().top > bars[i - 1].getBoundingClientRect().top)
    )
  })
  await page.setViewportSize({ width: 1366, height: 875 })
  await click('入门')
  await pageLength(2).click()
  console.log('曲库三档小节数、末页、循环缩放定位、播放中切换、刷新偏好及手机折行通过')

  await click('我的片段')
  await click('2 弦 1 品，C4')
  await click('结束录入')
  await click('弹对再走')
  await page.waitForFunction(() => !!window.tone)
  await tone(261.63)
  await btn('再练一遍').waitFor()
  await ended()
  await click('基本功练习')
  assert.equal(await at('.drill-groups button').count(), 8)
  assert.equal(await btn('和弦转换').count(), 0)
  assert.equal(await btn('专项训练').count(), 0)
  await shot('training')
  for (let i = 0; i < 8; i++) {
    await at('.drill-picker summary').click()
    await at('.drill-groups button').nth(i).click()
  }
  await click('和弦库')
  for (let i = 0; i < 6; i++) {
    await click('全部和弦')
    await at('.book-pick').nth(i).click()
    await click('和弦试听')
    await click('分解和弦')
    await click('逐弦检查')
  }
  await click('查看 Am 和弦')
  await shot('chord-study')
  await click('和弦转换')
  await shot('change')
  const pickOption = async (label, option) => {
    await page.getByRole('button', { name: new RegExp(label) }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  await pickOption('换和弦拍数', '2')
  await page.getByRole('slider', { name: '转换速度' }).press('End')
  await click('开始转换')
  await wait('button.current[aria-label="练习 C"]')
  await click('暂停转换')
  await click('手动换一次')
  await wait('button.current[aria-label="练习 Am"]')
  await pickOption('第二个和弦', 'D')
  await click('手动换一次')
  await wait('button.current[aria-label="练习 D"]')
  await click('快速调音')
  await shot('tuner')
  await click('开启麦克风')
  await wait('.signal')
  for (const [hz, note] of [
    [82.41, 'E2'],
    [110, 'A2'],
    [146.83, 'D3'],
    [196, 'G3'],
    [246.94, 'B3'],
    [329.63, 'E4'],
  ]) {
    await tone(hz)
    await page.waitForFunction((n) => document.querySelector('.centered .note-name')?.innerText === n, note)
  }
  await shot('tuning')
  await at('.tune-row button').first().click()
  await tone(80)
  await page.waitForFunction(() => document.querySelector('.dial h2').innerText.includes('偏低'))
  await tone(84)
  await page.waitForFunction(() => document.querySelector('.dial h2').innerText.includes('偏高'))
  await click('真琴音符识别')
  await tone(329.63)
  await page.waitForFunction(() => document.querySelectorAll('.possible button').length === 2)
  await shot('recognize')
  await click('吉他调音')
  await click('试听 5 弦')
  await ended()
  await page.evaluate(() => (window.fail = true))
  await click('开启麦克风')
  await wait('[role=alert]')
  await page.evaluate(() => {
    window.fail = false
    window.delay = true
  })
  await click('开启麦克风')
  await page.waitForFunction(() => !!window.resolveMic)
  // 关闭弹窗后才取得权限时，新到的麦克风也必须立即释放。
  await click('关闭')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await click('乐理手册')
  await page.evaluate(() => window.resolveMic())
  await ended()
  for (let i = 0; i < 7; i++) {
    if (i) await at('.guidebook [data-slot="accordion-trigger"]').nth(i).click()
    const quiz = at('.guidebook [data-slot="accordion-item"]').nth(i)
    const demo = quiz.locator('.try-audio button')
    if (await demo.count()) await demo.first().click()
    await quiz.locator('.answers button').nth([0, 2, 1, 1, 0, 0, 2][i]).click()
    await quiz.getByRole('button', { name: '下一题' }).click()
    await quiz.locator('.answers button').nth([1, 0, 2, 1, 1, 1, 1][i]).click()
    await quiz.getByRole('button', { name: '重新练习' }).waitFor()
    if (i === 0) await shot('quiz')
  }
  console.log('8 个基本功、原有 6 个和弦、定时转换、模拟六弦调音、误差方向、权限回收与 14 道题通过')
  await click('节拍器')
  const bpm = page.getByLabel('每分钟拍数')
  assert.equal(await bpm.inputValue(), '61')
  await bpm.fill('180')
  await bpm.press('Enter')
  await click('2/4')
  await at('.advanced-tempo summary').click()
  await at('.trainer-options .pill').first().click()
  await pickOption('提速间隔', '1')
  await pickOption('目标速度', '200')
  await at('.trainer-options .pill').last().click()
  await pickOption('有声小节', '1')
  await page.evaluate(() => (window.notes = []))
  await click('开始打拍')
  await wait('.live-tempo.quiet')
  assert.equal(await at('.metro-number output').innerText(), '182')
  await shot('ramp')
  await page.waitForFunction(() => window.notes.length >= 4)
  await click('停止打拍')
  const beats = await page.evaluate(() => window.notes)
  assert.ok(Math.abs(beats[2].when - beats[0].when - 120 / 180 - 120 / 182) < 0.004)
  assert.ok(Math.abs(beats[3].when - beats[2].when - 60 / 184) < 0.004)
  for (const width of [320, 365, 390, 430, 675, 680, 768, 860, 900, 930, 1024, 1200, 1366]) {
    await page.setViewportSize({ width, height: 844 })
    for (const item of ['节拍器', '练习曲库', '基本功练习', '和弦库', '快速调音', '乐理手册']) {
      await click(item)
      if (item === '练习曲库') {
        await at('.song-option').first().click()
        if (width <= 675) await click('更多练习设置')
        await at('.layer-strip button').last().click()
        if (width <= 675) await click('关闭')
        await click('双手指法')
        await sizes(item + '双手图')
        await click('双手指法')
      }
      if (item === '和弦库') {
        for (const part of ['逐弦检查', '分解和弦', '扫弦练习', '和弦转换']) {
          await click(part)
          await sizes(part)
        }
      }
      await sizes(item)
      if (width === 390) await shot('mobile-' + item)
      if (item === '快速调音') {
        await click('关闭')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
      }
    }
  }
  assert.deepEqual(errors, [])
  console.log('提速、静音小节的真实调度间隔以及新增页面 13 档宽度和外部请求检查通过')
} finally {
  await browser.close()
}
