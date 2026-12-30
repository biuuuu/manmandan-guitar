import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { screenPath } from './screenshots.mjs'

const base = process.env.PRACTICE_URL ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
page.setDefaultTimeout(5000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const wait = (selector) => page.locator(selector).first().waitFor()
const beat = (n) => wait('.beat.selected[data-beat="' + n + '"]')
const choose = async (n) => {
  const picker = page.getByRole('button', { name: /课程目录/ })
  await picker.click()
  const directory = page.getByRole('dialog', { name: '课程目录' })
  await directory.locator('.lesson').nth(n).click()
  await directory.waitFor({ state: 'hidden' })
  assert.ok((await picker.innerText()).includes('第 ' + String(n + 1).padStart(2, '0') + ' 课'))
}
const snap = (name) => page.screenshot({ path: screenPath(name) })
const select = async (label, n) => {
  await page.getByRole('button', { name: new RegExp(label) }).click()
  await page
    .getByRole('listbox', { name: label })
    .getByRole('option', { name: String(n), exact: true })
    .click()
}
async function loop(first, last) {
  await click('循环播放')
  await select('起始小节', first)
  await select('结束小节', last)
  await page.getByText('自动提速', { exact: true }).click()
  await select('提速间隔', 1)
  await select('提速幅度', 5)
  await snap('range-' + first)
  await click('应用循环')
}
try {
  // 单独的浏览器上下文只用本地合成音与虚拟输入，不改日常练习数据或请求硬件权限。
  await page.addInitScript(() => {
    const key = 'manmandan:practice:v1'
    if (!localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ index: 0, done: [], prefs: { realGuitar: false } }))
    const streams = []
    window.liveInputs = () =>
      streams.flatMap((stream) => stream.getTracks()).filter((t) => t.readyState === 'live').length
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const out = ctx.createMediaStreamDestination()
      streams.push(out.stream)
      return out.stream
    }
  })
  await page.goto(base)
  await beat(1)
  await page.locator('[data-beat="6"]').click()
  await beat(6)
  // 检查读谱弹窗本身，避免页面没有横向滚动条，弹窗里的图例却挤到一起。
  await click('怎么看谱')
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  for (const width of [880, 390, 320]) {
    await page.setViewportSize({ width, height: 742 })
    const layout = await dialog.evaluate((el) => {
      const body = el.querySelector('.modal__body')
      const symbols = [...el.querySelectorAll('.rhythm-key > div')]
      return {
        width: el.offsetWidth,
        overflow: body.scrollWidth > body.clientWidth,
        columns: symbols.filter((cell) => cell.offsetTop === symbols[0].offsetTop).length,
      }
    })
    assert.ok(layout.width <= width - 24 && !layout.overflow)
    if (width === 880) assert.ok(layout.width >= 760)
    assert.equal(layout.columns, width === 880 ? 4 : 2)
  }
  await click('试一试')
  await dialog.waitFor({ state: 'hidden' })
  // 手机和桌面都只用顶栏入口。展开菜单后检查，防止重复按钮藏在菜单里。
  for (const width of [320, 375, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 768 })
    await click('工具')
    assert.deepEqual(await page.locator('.section-list button').allTextContents(), ['节拍器', '乐理手册'])
    for (const name of ['快速调音', '练习设置']) {
      const entry = button(name)
      assert.equal(await entry.count(), 1)
      const rect = await entry.boundingBox()
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width && rect.y >= 0 && rect.height > 0)
    }
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 320, height: 640 })
  const practiceURL = page.url()
  for (const name of ['练习设置', '快速调音']) {
    await click(name)
    await dialog.waitFor()
    await click('关闭')
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(page.url(), practiceURL)
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await beat(6)
  await click('快速调音')
  await wait('[role=dialog] .tuner')
  await click('开启麦克风')
  await page.waitForFunction(() => window.liveInputs() === 1)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.liveInputs() === 0)
  await beat(6)
  await click('弹对再走')
  await page.waitForFunction(() => window.liveInputs() === 1)
  await click('工具')
  await click('节拍器')
  await wait('.metronome')
  await page.waitForFunction(() => window.liveInputs() === 0)
  await click('练习')
  await click('练习室')
  await beat(6)
  await choose(1)
  await beat(1)
  await choose(0)
  await beat(6)
  await page.reload()
  await beat(6)
  console.log('快速调音、麦克风释放、换课、切页、刷新续练通过')
  await loop(2, 2)
  await click('上一个音')
  await beat(5)
  await click('上一个音')
  await beat(8)
  await click('下一个音')
  await beat(5)
  await click('加快 5 BPM')
  await click('听示范')
  await page.waitForFunction(() => document.querySelector('.bpm')?.textContent.includes('70'), null, {
    timeout: 7000,
  })
  await click('暂停')
  await click('循环播放')
  await click('关闭循环')
  await click('放大线谱')
  await click('收起指板')
  await snap('focus')
  await page.keyboard.press('Escape')
  await wait('.score-workspace:not(.expanded)')
  await page.reload()
  await click('展开指板')
  await click('进阶')
  await wait('.rhythmic')
  await click('入门')
  await wait('.beat')
  const bars = page.locator('.score-grid .bar')
  await bars.first().dragTo(bars.last())
  await wait('.loop-selected')
  assert.equal(await page.locator('.loop-selected').count(), 2)
  console.log('选段循环、首尾跳转、播放提速、专注和指板折叠通过')
  await click('练习曲库')
  await page.getByLabel('搜索曲目').fill('小星星')
  await page.locator('.star-song').first().click()
  await click('收藏')
  assert.equal(await page.locator('.song-row').count(), 1)
  await page.locator('.song-option').first().click()
  await wait('.song-desk')
  await page.setViewportSize({ width: 390, height: 844 })
  await loop(5, 8)
  await page
    .getByText(/第 5–6 小节/)
    .first()
    .waitFor()
  await click('4 小节')
  await page
    .getByText(/第 5–8 小节/)
    .first()
    .waitFor()
  await page.locator('[data-beat="49"]').click()
  await page.reload()
  await beat(49)
  await page
    .getByText(/第 5–8 小节/)
    .first()
    .waitFor()
  assert.equal(await page.locator('.loop-selected').count(), 4)
  await click('返回曲库')
  await click('最近练习')
  assert.equal(await page.locator('.song-row').count(), 1)
  await click('我的片段')
  await click('2 弦 1 品，C4')
  await click('2 弦 3 品，D4')
  await click('撤回末音')
  await click('结束录入')
  await page.reload()
  await beat(1)
  assert.equal(await page.locator('.tab-number').count(), 1)
  console.log('曲库检索、收藏、最近练习、跨页循环、切换页长、片段录入通过')
  await click('和弦库')
  await click('全部和弦')
  const initial = await page.locator('.quick-choice[aria-pressed=true]').textContent()
  await page.getByPlaceholder(/搜索和弦/).fill('Fmaj7')
  assert.equal(await page.locator('.quick-choice[aria-pressed=true]').textContent(), initial)
  await click('查看 Fmaj7 和弦')
  await wait('.book-practice')
  assert.equal(await page.locator('.quick-choice[aria-pressed=true]').textContent(), 'Fmaj7')
  await click('扫弦练习')
  await click('和弦转换')
  await click('练习')
  await click('基本功练习')
  await page.locator('.drill-picker summary').click()
  await page.locator('.drill-groups button').nth(1).click()
  await wait('.training .score-workspace')
  await click('练习')
  await click('唱名练习')
  await wait('.sol-page')
  await click('练习')
  await click('指板探索')
  await click('音阶分布')
  await click('0–20 品')
  await select('音阶调性', 'G')
  await wait('.explore .position.active')
  await click('工具')
  await click('节拍器')
  await page.locator('.advanced-tempo summary').click()
  await wait('.trainer-line')
  await click('开始打拍')
  await click('停止打拍')
  await click('工具')
  await click('乐理手册')
  await page.locator('.guide-example .beat').first().click()
  console.log('和弦目录、练习方式、基本功、唱名、指板、节拍器和手册通过')
  await page.goto(base + '#/tuner')
  await wait('[role=dialog] .tuner')
  await page.waitForURL('**/#/')
  await click('关闭')
  await dialog.waitFor({ state: 'hidden' })
  await wait('.lesson-room')
  console.log('顶栏入口、窄屏弹窗和旧调音链接通过')
  assert.deepEqual(errors, [])
} catch (error) {
  await snap('failure')
  console.log(errors.slice(0, 3))
  throw error
} finally {
  await browser.close()
}
