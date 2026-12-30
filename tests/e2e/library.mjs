import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { startPage, actions } from './session.mjs'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  // 用离线合成音色观察真实排音，试听前后比较当前曲目和已保存的练习游标。
  await page.addInitScript(() => {
    window.notes = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration > 1) window.notes++
      return start.apply(this, args)
    }
  })
  await startPage(page)
  const click = actions(page)
  const search = page.getByLabel('搜索曲目')
  const option = (id) => page.locator('[data-song="' + id + '"]')
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('manmandan:practice:v1')).study)
  const preview = page.locator('.song-preview[aria-pressed="true"]')
  await click('练习曲库')
  await search.fill('一次就好')
  assert.equal(await page.locator('.song-row').count(), 1)
  assert.equal(await page.locator('.song-option').count(), 2)
  await click('收藏 一次就好（弹唱版）')
  await click('收藏')
  assert.equal(await page.locator('.song-option').count(), 1)
  assert.ok(await option('yici-jiuhao-strum').isVisible())
  await click('全部曲目')
  await search.fill('周深')
  await option('dayu').click()
  // 拨响的音和可以留住的手指允许重合。移到同弦高品时，检查指板与手掌图是否同步。
  const grip = page.locator('.instrument[data-grip="Fmaj7"]')
  await grip.waitFor()
  assert.equal(await grip.locator('.position.active[data-retain]').count(), 2)
  assert.equal(await grip.locator('[data-retain]').count(), 3)
  assert.equal(await grip.locator('.open[data-retain]').count(), 0)
  await page.locator('.score-grid .beat').nth(3).click()
  assert.equal(await grip.locator('.position.active .dot').innerText(), '4')
  assert.equal(await grip.locator('.position.held[aria-label^="2 弦 1 品"] .dot').innerText(), '1')
  await click('双手指法')
  await page.locator('[data-finger="left-1"][data-state="held"]').waitFor()
  await page.locator('[data-finger="left-4"][data-state="active"]').waitFor()
  assert.match(await page.locator('.hands').innerText(), /食指\s*2 弦 1 品/)
  await click('双手指法')
  await page.locator('.score-grid .beat').nth(9).click()
  await page.locator('.instrument[data-grip="Em"]').waitFor()
  await page.locator('.score-grid .beat').first().click()
  await grip.waitFor()
  await click('下一句')
  await click('加快 5 BPM')
  await click('返回曲库')
  assert.equal(await search.inputValue(), '周深')
  await search.clear()
  await page.getByText(/第 3 \/ 24 小节 · 69 BPM/).waitFor()
  await click('继续练习')
  await page
    .getByText(/第 3–4 小节/)
    .first()
    .waitFor()
  await click('返回曲库')
  const before = await saved()
  const position = () => page.evaluate(() => localStorage.getItem('manmandan:position:v1:song:dayu'))
  const point = await position()
  assert.ok(JSON.parse(point).cursor > 0)
  await search.fill('周深')
  await click('试听 大鱼 指弹')
  await page.waitForFunction(() => window.notes > 0)
  await click('停止试听 大鱼 指弹')
  await click('试听 大鱼 指弹')
  await click('练习设置')
  await click('关闭')
  assert.equal(await preview.count(), 0)
  assert.deepEqual(await saved(), before)
  assert.equal(await position(), point)
  await search.clear()
  await click('试听 小星星 分层指弹')
  await click('试听 欢乐颂 分层指弹')
  assert.equal(await preview.count(), 1)
  await search.fill('毛不易')
  assert.equal(await preview.count(), 0)
  await search.clear()
  console.log('分版本收藏、原位续练、试听切换与进度隔离通过')
  for (const width of [1280, 880, 390, 320]) {
    await page.setViewportSize({ width, height: 700 })
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const target = option('xiangwozheyangderen')
    const top = (await target.boundingBox()).y
    const y = await page.evaluate(() => window.scrollY)
    assert.ok(y > 0)
    await target.click()
    await page.locator('.song-desk').waitFor()
    if (width === 390) await page.goBack()
    else await click('返回曲库')
    await target.waitFor()
    await page.waitForFunction(
      (top) =>
        Math.abs(
          document.querySelector('[data-song="xiangwozheyangderen"]').getBoundingClientRect().top - top,
        ) < 3,
      top,
    )
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await click('筛选')
  await page.getByLabel('选择弹法').selectOption('指弹')
  await page.getByLabel('选择难度').selectOption('初级')
  await page.getByLabel('免变调夹', { exact: true }).check()
  await page.getByLabel('曲目排序').selectOption('最近添加')
  await page.locator('.filter-toggle').click()
  assert.ok(await option('youhebuke').isVisible())
  assert.equal(await option('yici-jiuhao-strum').count(), 0)
  await option('youhebuke').click()
  await page.getByRole('heading', { name: '有何不可', exact: true }).waitFor()
  await click('返回曲库')
  assert.equal(await page.getByLabel('选择难度').inputValue(), '初级')
  await click('清除筛选')
  assert.ok(await option('yici-jiuhao-strum').isVisible())
  assert.deepEqual(errors, [])
  console.log('电脑与手机返回定位、弹法难度组合筛选、排序后按原谱打开通过')
} finally {
  await browser.close()
}
