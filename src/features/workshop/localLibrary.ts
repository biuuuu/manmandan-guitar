/// <reference types="vite/client" />
import type { Song } from '../../lib/repertoire'

// 加载 local-scores 目录下的 JSON 谱面，随离线版、本地开发和 PWA 构建一并打包。
const files = import.meta.glob<Song>('../../../local-scores/*.json', {
  eager: true,
  import: 'default',
})

export const localSongs = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, song]) => song)
