import { pathToFileURL } from 'node:url'

// 日常检查直接连开发服务；离线包检查仍能验证页面没有外部请求。
export const target = process.env.PRACTICE_URL ?? pathToFileURL('慢慢弹.html').href
export const unexpectedRequest = (url) =>
  url.startsWith('http') && new URL(url).origin !== new URL(target).origin
export async function startPage(page) {
  // 旧用例逐个比较吉他和节拍的原始波形，关闭鼓轨，三路合奏由独立用例验证。
  await page.addInitScript(() => {
    const key = 'manmandan:practice:v1'
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({ index: 0, done: [], prefs: { realGuitar: false }, mix: { enabled: false } }),
      )
  })
  await page.goto(target, { timeout: 20000 })
  await page.locator('nav').waitFor()
}

// matchMedia 的通知在视口变化后才到达，等新导航和谱面容器完成布局再量宽度。
export async function resize(page, width, height = 844) {
  await page.setViewportSize({ width, height })
  await page.locator(width <= 675 ? '.phone-mode' : '.site-head').waitFor({ state: 'attached' })
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

export const actions = (page) => async (name) => {
  const button = (label) => page.getByRole('button', { name: label, exact: true }).first()
  // 子页只有返回按钮。先退回来源栏目，再走实际的底部导航。
  const phone = page.viewportSize()?.width <= 675
  const dest = {
    练习室: '练习',
    基本功练习: '练习',
    唱名练习: '练习',
    指板探索: '练习',
    练习曲库: '曲库',
    我的片段: '曲库',
    和弦库: '和弦',
    快速调音: '工具',
    节拍器: '工具',
    乐理手册: '工具',
  }[name]
  if (phone && dest) {
    await page.locator('.phone-mode').waitFor({ state: 'attached' })
    if (!(await page.locator('.phone-tabs').isVisible())) {
      await page.locator('.phone-title > button, .phone-head > button[aria-label="返回上级"]').first().click()
    }
    await page.locator('.phone-tabs').getByRole('button', { name: dest, exact: true }).click()
    if (name === '练习曲库') return
    if (name === '和弦库') {
      await button('进入和弦练习').click()
      return
    }
    if (name === '练习室') {
      await button('课程目录').click()
      await page.locator('.lesson[aria-current=step]').click()
      return
    }
    await button(name === '基本功练习' ? '基本功' : name).click()
    return
  }
  if (['练习室', '指板探索', '基本功练习', '唱名练习'].includes(name)) await button('练习').click()
  if (['节拍器', '乐理手册'].includes(name)) await button('工具').click()
  if (name === '我的片段') await button('练习曲库').click()
  if (/^查看 .+ 和弦$/.test(name) && (await button('全部和弦').isVisible())) await button('全部和弦').click()
  await button(name).click()
}
