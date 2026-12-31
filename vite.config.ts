import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 默认构建把图形、样式和程序合进单个页面（慢慢弹.html），双击就能离线练琴。
// `vite build --mode pwa`（npm run build:web）用于线上 HTTPS 部署，开启代码分包与 PWA 离线缓存。
export default defineConfig(({ mode }) => {
  const isPwa = mode === 'pwa'
  return {
    base: './',
    publicDir: isPwa ? 'public' : false,
    esbuild: { jsx: 'automatic' },
    plugins: [
      tailwindcss(),
      isPwa
        ? VitePWA({
            // 更新先等待，用户同意后再切换，避免正在练习的旧页面加载不到旧分包。
            registerType: 'prompt',
            injectRegister: false,
            includeAssets: ['icon-192.png', 'icon-512.png'],
            manifest: {
              name: '慢慢弹 · 民谣吉他练习室',
              short_name: '慢慢弹',
              description: '民谣吉他练习室，包含课程、曲库、54 个和弦、唱名练习、节拍器与麦克风调音跟练。',
              lang: 'zh-CN',
              theme_color: '#faf9f6',
              background_color: '#faf9f6',
              display: 'standalone',
              start_url: '.',
              scope: '.',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
              ],
            },
            workbox: {
              clientsClaim: true,
              globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
              // 曲库数据随主程序打包，预留缓存空间，保证新增曲谱后仍能完整离线使用。
              maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
              runtimeCaching: [
                {
                  // 缓存 smplr 拉取的钢弦木吉他采样，首次在线播放后可离线使用。
                  urlPattern:
                    /^https:\/\/(gleitz\.github\.io\/midi-js-soundfonts|goldst\.dev\/midi-js-soundfonts|smpldsnds\.github\.io)\//,
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'guitar-soundfonts',
                    expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 90 },
                    cacheableResponse: { statuses: [0, 200] },
                  },
                },
              ],
            },
          })
        : viteSingleFile(),
    ],
  }
})
