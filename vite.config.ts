import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 把图形、样式和程序合进一个页面，双击就能练琴，无需本地服务。
export default defineConfig({
  plugins: [tailwindcss(), viteSingleFile()],
  esbuild: { jsx: 'automatic' },
})
