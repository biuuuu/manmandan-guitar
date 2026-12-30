import { pathToFileURL } from 'node:url'

// 日常检查直接连开发服务；离线包检查仍能验证页面没有外部请求。
export const target = process.env.PRACTICE_URL ?? pathToFileURL('慢慢弹.html').href
export const unexpectedRequest = (url) =>
  url.startsWith('http') && new URL(url).origin !== new URL(target).origin
export async function startPage(page) {
  if (target.startsWith('http')) {
    // 本地测试只使用 Web Audio 合成音，以便准确比较波形和每次排音时间。
    await page.addInitScript(() => {
      const key = 'manmandan:practice:v1'
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify({ index: 0, done: [], prefs: { realGuitar: false } }))
    })
  }
  await page.goto(target, { timeout: 20000 })
  await page.locator('nav').waitFor()
}

export const actions = (page) => async (name) => {
  const button = (label) => page.getByRole('button', { name: label, exact: true }).first()
  if (['练习室', '指板探索', '基本功练习', '唱名练习'].includes(name)) await button('练习').click()
  if (['节拍器', '乐理手册'].includes(name)) await button('工具').click()
  if (name === '我的片段') await button('练习曲库').click()
  if (/^查看 .+ 和弦$/.test(name) && (await button('全部和弦').isVisible())) await button('全部和弦').click()
  await button(name).click()
}
