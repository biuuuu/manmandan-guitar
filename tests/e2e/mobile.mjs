import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { startPage } from './session.mjs'
import { screenPath } from './screenshots.mjs'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
page.setDefaultTimeout(6000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const at = (selector) => page.locator(selector)
const tap = (name) => page.getByRole('button', { name, exact: true }).tap()
const cdp = await page.context().newCDPSession(page)
const touch = (type, ...points) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
const close = async () => {
  await tap('关闭')
  await at('[role=dialog]').waitFor({ state: 'hidden' })
}
const snap = async (name) => {
  await page.waitForTimeout(270)
  await page.screenshot({ path: screenPath('phone-' + name) })
}
const fits = async (label) => {
  const result = await page.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll('.phone-sheet-body,.score-workspace,.score-grid,.phone-dock'),
    ]
      .filter((e) => e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
  )
  assert.deepEqual(result, [], label)
}

async function checkNavigation() {
  // history.length 包含可前进的记录，当前位置才能判断“返回”是否真的退了一层。
  const depth = async () => (await cdp.send('Page.getNavigationHistory')).currentIndex
  const root = await depth()
  const tab = async (name) => {
    await at('.phone-tabs').getByRole('button', { name, exact: true }).tap()
    await at('.phone-tabs button[aria-current=page]').filter({ hasText: name }).waitFor()
    assert.equal(await depth(), root, name + ' 应平级切换')
    assert.equal(await at('[aria-label=返回上级],.play-dock').count(), 0)
  }
  const child = async (entry, parent) => {
    await tap(entry)
    const back = at('.phone-head button[aria-label=返回上级]')
    await back.waitFor()
    assert.equal(await back.innerText(), parent)
    assert.equal(await at('.phone-tabs').count(), 0)
    assert.equal(await depth(), root + 1)
    await fits(entry)
  }
  const returned = async (name) => {
    await at('.phone-tabs button[aria-current=page]').filter({ hasText: name }).waitFor()
    assert.equal(await depth(), root)
  }
  for (const name of ['曲库', '和弦', '练习', '工具', '曲库']) await tab(name)
  await at('.song-option').first().waitFor()
  await page.evaluate(() => scrollTo(0, 360))
  await tab('工具')
  await tab('曲库')
  assert.equal(await page.evaluate(() => scrollY), 360)
  await tab('曲库')
  assert.equal(await page.evaluate(() => scrollY), 0)
  const search = page.getByLabel('搜索曲目')
  await search.fill('小星星')
  await tab('和弦')
  await tab('曲库')
  assert.equal(await search.inputValue(), '小星星')
  await search.clear()
  for (const [name, entry] of [
    ['曲库', '我的片段'],
    ['工具', '节拍器'],
    ['工具', '乐理手册'],
    ['工具', '指板探索'],
    ['练习', '指板探索'],
    ['练习', '唱名练习'],
    ['和弦', '查看 Am 和弦'],
  ]) {
    await tab(name)
    await child(entry, name)
    if (entry === '指板探索' && name === '工具') {
      await page.reload()
      await at('.explore').waitFor()
      await page.goBack()
      await returned(name)
      await page.goForward()
      await at('.explore').waitFor()
      assert.equal(await at('[aria-label=返回上级]').innerText(), name)
      // 返回后换栏目，再前进到同一个指板，按钮文字要与实际的返回位置一致。
      await tap('返回上级')
      await returned(name)
      await tab('曲库')
      await page.goForward()
      await at('.explore').waitFor()
      assert.equal(await at('[aria-label=返回上级]').innerText(), '曲库')
      await tap('返回上级')
      await returned('曲库')
      continue
    }
    if (name === '和弦') {
      for (const mode of ['分解和弦', '扫弦练习', '和弦转换', '逐弦检查']) {
        await tap(mode)
        assert.equal(await at('.phone-tabs').count(), 0)
        assert.equal(await depth(), root + 1)
      }
    }
    await tap('返回上级')
    await returned(name)
  }
  await tab('练习')
  console.log('四个栏目平级切换、保留位置和搜索、全部子页返回、刷新和前进后退通过')
}
try {
  // 在隔离的触屏上下文中记录常亮锁的申请和释放，禁止访问真实麦克风。
  await page.addInitScript(() => {
    window.locks = 0
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          window.locks++
          return {
            released: false,
            release() {
              this.released = true
              window.locks--
              return Promise.resolve()
            },
          }
        },
      },
    })
  })
  await startPage(page)
  assert.deepEqual(await at('.phone-tabs button').allTextContents(), ['练习', '曲库', '和弦', '工具'])
  await snap('home')
  await checkNavigation()
  await tap('课程目录')
  await at('.lesson').first().tap()
  await tap('更多练习设置')
  await tap('本课讲解')
  await close()
  await tap('返回练习')
  await tap('曲库')
  await at('.song-option').first().tap()
  await at('.phone-score').waitFor()
  assert.equal(await at('.phone-tabs').count(), 0)
  assert.equal(await at('.phone-dock>button').count(), 5)
  assert.ok(
    await at('.phone-dock>button').evaluateAll((nodes) =>
      nodes.every((n) => n.offsetWidth >= 44 && n.offsetHeight >= 44),
    ),
  )
  assert.ok((await at('.staff').first().boundingBox()).y < 160)
  await snap('score')
  // 双击空白只切换专注，不应触发点谱定位。
  const row = await at('.original-row').first().boundingBox()
  await page.touchscreen.tap(row.x + 90, row.y + 6)
  await page.touchscreen.tap(row.x + 90, row.y + 6)
  await at('.phone-score.expanded').waitFor()
  await tap('退出放大')
  await tap('声音')
  await tap('伴奏')
  await at('.groove-grid').waitFor()
  await tap('混音')
  await at('.mixer').waitFor()
  await tap('打拍')
  await at('.sound-choices button').first().tap()
  await fits('混音面板')
  const handle = await at('.phone-sheet-head').boundingBox()
  await touch('touchStart', [170, handle.y + 12])
  await touch('touchMove', [170, handle.y + 100])
  await touch('touchEnd')
  await at('.phone-sheet').waitFor({ state: 'hidden' })
  await tap('显示指法')
  assert.equal(await at('.instrument').count(), 0)
  await tap('显示指法')
  await at('.instrument').waitFor()
  await tap('全谱')
  await page.evaluate(() => scrollTo(0, 0))
  const point = await at('.beat').first().boundingBox()
  await touch('touchStart', [point.x + 10, point.y + 15])
  await at('.loop-anchor').waitFor()
  await touch('touchEnd')
  await at('.bar').nth(2).locator('.beat').first().tap()
  await page.waitForFunction(() => document.querySelectorAll('.loop-selected').length === 3)
  await tap('循环播放')
  await tap('关闭循环')
  await page.evaluate(() => scrollTo(0, 0))
  await touch('touchStart', [144, 180], [235, 180])
  await touch('touchMove', [98, 180], [281, 180])
  await touch('touchEnd')
  await page.waitForFunction(
    () => document.querySelector('.phone-score').style.getPropertyValue('--score-zoom') === '1.4',
  )
  await fits('双指放大')
  await tap('更多练习设置')
  await tap('放大线谱')
  assert.equal(await at('.phone-score').evaluate((el) => el.style.getPropertyValue('--score-zoom')), '1')
  await page.waitForFunction(() => window.locks === 1)
  await tap('退出放大')
  await page.waitForFunction(() => window.locks === 0)
  await tap('播放')
  await at('[aria-label=暂停]').waitFor()
  await touch('touchStart', [171, 580])
  for (let y = 550; y >= 210; y -= 35) await touch('touchMove', [171, y])
  await touch('touchEnd')
  await at('.resume-follow').waitFor()
  await tap('跟随播放')
  await page.setViewportSize({ width: 844, height: 390 })
  await at('.phone-score.immersive').waitFor()
  await snap('horizontal')
  await tap('显示控制栏')
  await tap('暂停')
  await page.setViewportSize({ width: 320, height: 667 })
  await tap('分段练')
  await fits('小屏分段')
  await tap('返回曲库')
  await tap('练习')
  await at('.phone-resume').tap()
  await at('.song-desk').waitFor()
  await tap('返回练习')
  await tap('曲库')
  // 最窄视口放到最大时也保留每个和弦图独立的点击区域。
  await at('[data-song="xiangwozheyangderen"]').tap()
  await tap('更多练习设置')
  await tap('进阶')
  await at('.phone-stand').tap()
  await at('.full-score.expanded .bar[data-measure="31"]').waitFor()
  await fits('谱架模式')
  assert.ok(
    await at('.original-row').evaluateAll((rows) =>
      rows.every((row) => {
        const shapes = [...row.querySelectorAll('.tab-chord')].map((el) => el.getBoundingClientRect())
        return shapes.every((box, i) => !i || box.left >= shapes[i - 1].right - 1)
      }),
    ),
  )
  await tap('退出放大')
  await tap('返回曲库')
  await tap('工具')
  await tap('快速调音')
  assert.equal(await at('.tuning-keys .tune-row').count(), 6)
  await fits('调音器')
  await close()
  await tap('节拍器')
  for (const button of await at('.phone-metro button').all()) {
    await button.tap()
    await at('.phone-sheet').waitFor()
    await fits(await button.innerText())
    await close()
  }
  assert.deepEqual(errors, [])
  console.log('触屏导航、底栏、面板下拉、长按选段、双指缩放、常亮、滚动跟随、横屏及续练通过')
} catch (e) {
  await snap('failure')
  console.error(errors)
  throw e
} finally {
  await browser.close()
}
