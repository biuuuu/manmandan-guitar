/// <reference types="vite/client" />
import type { Song } from '../../lib/repertoire'

// 本地谱只随离线版和本地开发加载，公开 PWA 构建不包含这些歌词和谱面。
const files =
  import.meta.env.MODE === 'pwa'
    ? {}
    : import.meta.glob<Song>('../../../local-scores/*.json', { eager: true, import: 'default' })

export const localSongs = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, song]) => song)
