import { startPage, actions, unexpectedRequest } from './session.mjs'
import { screenPath } from './screenshots.mjs'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { lessons, loc, pitch } from '../../src/lib/music.ts'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
const page = await browser.newPage({ viewport: { width: 1366, height: 840 } })
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  if (unexpectedRequest(req.url())) errors.push(req.url())
})
page.setDefaultTimeout(5000)
const click = actions(page)
async function toggleClick() {
  await click('随谱打拍')
  await page.getByRole('switch', { name: '开启随谱打拍' }).click()
  await click('关闭打拍面板')
}
const screenshot = async (name) => {
  await page.waitForTimeout(195)
  await page.screenshot({ path: screenPath(name) })
}
const measure = async (label) => {
  const result = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    view: innerWidth,
  }))
  assert.ok(result.width <= result.view, label + ' 超出屏幕 ' + JSON.stringify(result))
}
const lesson = async (i) => {
  await page.getByRole('button', { name: /课程目录/ }).click()
  await page.locator('.lesson:visible').nth(i).click()
  assert.equal(await page.locator('h1').innerText(), lessons[i].title)
}
try {
  // 检查 Web Audio 的波形和调度时间，不请求麦克风。
  await page.addInitScript(() => {
    window.played = []
    const original = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      const data = this.buffer.getChannelData(0)
      let peak = 0
      for (const v of data) peak = Math.max(peak, Math.abs(v))
      window.played.push({ when, peak, seconds: this.buffer.duration })
      return original.call(this, when, ...args)
    }
  })
  await startPage(page)
  await screenshot('practice')
  await click('本课讲解')
  assert.ok(await page.getByRole('dialog').isVisible())
  await screenshot('guide')
  await click('回到练习')
  await click('怎么看谱')
  await page.keyboard.press('Escape')
  assert.ok(!(await page.getByRole('dialog').isVisible()))
  await click('音名')
  assert.equal(await page.locator('.position.active').innerText(), 'C')
  await click('指法')
  await click('下一个音')
  assert.ok(
    await page
      .locator('.finger-position')
      .nth(0)
      .innerText()
      .then((t) => t.includes('2 弦 3 品')),
  )
  await page.keyboard.press('ArrowLeft')
  await page.locator('.beat').first().click()
  await page.keyboard.press('Space')
  await page.waitForSelector('[data-beat="2"].selected')
  await click('暂停')
  const samples = await page.evaluate(() => window.played)
  assert.ok(samples.every((s) => s.peak > 0.05 && s.peak < 1))
  assert.ok(Math.abs(samples.at(-1).when - samples.at(-2).when - 1) < 0.001)
  console.log('播放、暂停及音频波形通过', samples.at(-1))
  await click('加快 5 BPM')
  await toggleClick()
  await click('标记学会')
  await page.reload()
  assert.equal(await page.locator('.bpm').textContent(), '65 BPM')
  assert.equal(await page.locator('.mark').innerText(), '已学会')
  assert.equal(await page.getByRole('button', { name: '随谱打拍' }).getAttribute('aria-pressed'), 'true')
  await click('已学会')
  await click('减慢 5 BPM')
  await toggleClick()
  for (const [i, unit] of lessons.entries()) {
    await lesson(i)
    if (i === 4 || i === 6) await screenshot('lesson' + (i + 1))
    for (const [j, step] of unit.steps.entries()) {
      await page.locator('.beat').nth(j).click()
      assert.equal(await page.locator('.position.active').count(), step.notes.length)
      for (const note of step.notes) {
        const label = loc(note) + '，' + pitch(note).full
        assert.equal(
          await page.getByRole('button', { name: label, exact: true }).getAttribute('aria-pressed'),
          'true',
        )
      }
    }
  }
  console.log('已逐列检查 8 课的指板和六线谱')
  await lesson(5)
  await page.keyboard.press('Home')
  await page.evaluate(() => (window.played = []))
  await click('播放')
  await page.waitForTimeout(180)
  await click('暂停')
  const dual = await page.evaluate(() => window.played)
  assert.equal(dual.length, 2)
  assert.equal(dual[0].when, dual[1].when)
  await click('练习设置')
  await page.locator('[data-slot="switch-content"]').first().click()
  await screenshot('settings')
  await click('关闭')
  await lesson(3)
  await page.keyboard.press('Home')
  await click('调节速度')
  const speed = page.getByRole('slider', { name: '速度' })
  await speed.press('End')
  await page.keyboard.press('Escape')
  await click('循环播放')
  await click('应用循环')
  await toggleClick()
  await page.evaluate(() => (window.played = []))
  await click('播放')
  await page.waitForSelector('.play strong')
  await page.waitForTimeout(4100)
  const loop = await page.evaluate(() => window.played)
  const notes = loop.filter((v) => v.seconds > 1)
  assert.ok(notes.length > 8 && loop.length >= notes.length + 8, '循环/节拍器失效')
  assert.ok(Math.abs(notes[1].when - notes[0].when - 30 / 140) < 0.003)
  assert.equal(await page.locator('.play').getAttribute('aria-label'), '暂停')
  await click('暂停')
  console.log('节拍器、四拍预备、循环、时值、双音同步通过')
  await click('指板探索')
  await screenshot('explore')
  assert.deepEqual(await page.getByLabel('探索方式').locator('button').allTextContents(), [
    '自由拨弦',
    '音阶分布',
    '找音练习',
  ])
  await click('2 弦 3 品，D4')
  assert.match(await page.locator('.explorer-info').innerText(), /D4/)
  await click('随机听一个')
  assert.doesNotMatch(await page.locator('.explorer-info').innerText(), /D4/)
  await click('找音练习')
  const answer = await page
    .locator('.quiz h3')
    .innerText()
    .then((t) => t.split(' ')[1])
  await page
    .locator('.position[aria-label$="，' + answer + '"]')
    .first()
    .click()
  assert.match(await page.locator('.explorer-info').innerText(), /找到了/)
  await click('乐理手册')
  await page.locator('.guidebook [data-slot="accordion-trigger"]').nth(2).click()
  await screenshot('book')
  await page.locator('.scale-row button').first().click()
  await click('我的片段')
  await click('修改片段名称')
  await page.getByLabel('片段名称', { exact: true }).fill('逐音小练习')
  await click('完成命名')
  await click('＋5 弦')
  await click('2 弦 1 品，C4')
  await click('2 弦 3 品，D4')
  await click('1 弦 空弦，E4')
  assert.equal(await page.locator('.tab-number').count(), 4)
  await click('撤回末音')
  assert.equal(await page.locator('.tab-number').count(), 3)
  await click('播放')
  await page.waitForSelector('.play strong')
  await click('暂停')
  await click('新片段')
  assert.equal(await page.locator('.tab-number').count(), 0)
  await click('移除片段')
  await click('确认移除')
  await page.reload()
  await click('我的片段')
  assert.equal(await page.locator('.tab-number').count(), 3)
  assert.equal(await page.getByRole('button', { name: /切换片段/ }).innerText(), '逐音小练习')
  await click('继续录入')
  for (let i = 0; i < 7; i++) await click(i % 2 ? '2 弦 3 品，D4' : '1 弦 空弦，E4')
  await screenshot('clip')
  console.log('用户自录片段、加低音、播放、撤回、移除及重开通过')
  await click('练习室')
  for (const width of [320, 375, 390, 430, 680, 768, 900, 940, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 800 })
    for (const n of [0, 4, 6]) {
      await lesson(n)
      await measure(width + ' 课程 ' + n)
      if (width === 390 || width === 940) await screenshot(width + '-lesson-' + (n + 1))
    }
    await click('指板探索')
    await measure('自由拨弦')
    await click('找音练习')
    await measure('找音练习')
    await click('乐理手册')
    await measure('乐理')
    await click('我的片段')
    await measure('片段')
    if (width === 390) await screenshot('mobile-clip')
    await click('练习室')
  }
  assert.deepEqual(errors, [])
  console.log('无外部请求，课程进度、找音、手册及 11 档屏幕宽度通过')
} finally {
  await browser.close()
}
