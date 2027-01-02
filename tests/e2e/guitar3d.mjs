import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const base = process.env.PRACTICE_URL ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const width of [1250, 390, 320]) {
    const phone = width <= 675
    const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: phone, hasTouch: phone })
    page.setDefaultTimeout(10000)
    await page.emulateMedia({ reducedMotion: width === 320 ? 'reduce' : 'no-preference' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const button = (name) => page.getByRole('button', { name, exact: true }).first()
    const click = (name) => button(name).click()
    const viewer = page.locator('dialog.g3')
    const study = page.getByLabel('技巧示范')
    const speed = page.getByLabel('演示倍速')
    await page.addInitScript(() => {
      localStorage.setItem(
        'manmandan:practice:v1',
        JSON.stringify({
          index: 0,
          done: [],
          prefs: { realGuitar: false, lead: false },
          mix: { enabled: false },
        }),
      )
    })
    await page.goto(base + '#/lesson')
    await button('3D 指法').waitFor()
    assert.equal(
      await page.evaluate(() =>
        performance.getEntriesByType('resource').some((e) => e.name.includes('/Guitar3D.tsx')),
      ),
      false,
    )
    await click('3D 指法')
    await viewer.waitFor()
    // 叠加画布必须真正画出标注，不能只检查 canvas 节点是否创建。
    await page.waitForFunction(() => {
      const canvas = document.querySelector('.g3-stage canvas+canvas')
      return (
        canvas &&
        canvas.width > 240 &&
        canvas
          .getContext('2d')
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((x) => x > 0)
      )
    })
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflowY === 'hidden'), false)
    const fits = async () =>
      assert.ok(
        await viewer.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      )
    await fits()
    await click('显示与指号')
    // 首次进入尊重系统的减少动态效果偏好，手动选择后在重开时保持。
    const effects = viewer.getByLabel('弹奏特效')
    assert.equal(await effects.isChecked(), width !== 320)
    await effects.setChecked(true)
    const inset = viewer.getByLabel('右手小窗')
    assert.equal(await inset.isVisible(), !phone)
    if (!phone) {
      // 关掉指号后，叠加层只剩小窗边框。验证切换开关确实移除并恢复图层。
      const guides = viewer.getByLabel('指号和品位')
      const expectOverlay = (visible) =>
        page.waitForFunction((expected) => {
          const canvas = document.querySelector('.g3-stage canvas+canvas')
          const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
          return pixels.data.some((x) => x > 0) === expected
        }, visible)
      await guides.uncheck()
      await inset.uncheck()
      await expectOverlay(false)
      await inset.check()
      await expectOverlay(true)
      await guides.check()
    }
    const edit = viewer.locator('.g3-options select').first()
    await edit.selectOption('2')
    await click('显示与指号')
    await click('放大 3D 指法')
    await page.locator('.g3:modal').waitFor()
    await fits()
    for (const name of ['右手', '双手全景', '琴手视角', '指尖', '左手']) {
      await click(name)
      assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
    }
    await click('拉近镜头')
    await click('复位镜头')
    await study.selectOption('双弦滑音')
    await click('显示与指号')
    await effects.uncheck()
    await click('完成')
    await study.selectOption('击弦与勾弦')
    await speed.selectOption('0.25')
    await click('暂停演示')
    await click('3D 下一个音')
    assert.equal(await speed.inputValue(), '0.25')
    await study.selectOption('分解和弦')
    assert.equal(await button('右手').getAttribute('aria-pressed'), 'true')
    await study.selectOption('')
    assert.equal(await speed.inputValue(), '1')
    await page.keyboard.press('Escape')
    await page.locator('.g3[data-wide="false"]').waitFor()
    await speed.selectOption('0.5')
    await click('播放演示')
    await page.locator('.beat.selected[data-beat="2"]').first().waitFor()
    await click('暂停演示')
    await click('3D 上一个音')
    await click('返回平面指板')
    await button('3D 指法').waitFor()
    await click('3D 指法')
    assert.equal(await speed.inputValue(), '1')
    await click('显示与指号')
    assert.equal(await effects.isChecked(), false)
    assert.equal(await edit.inputValue(), '2')
    await click('返回平面指板')
    assert.deepEqual(errors, [])
    console.log(width + 'px 3D 跟谱、动作演示、全屏与指号保存通过')
    await page.close()
  }
} finally {
  await browser.close()
}
