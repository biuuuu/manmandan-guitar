import type { Song } from './types.ts'
import { classicSongs } from './classics.ts'
import { huguangshengSong } from './huguangsheng.ts'
import { breakupSong } from './breakup.ts'
import { huguangshengSimpleSong } from './huguangsheng-simple.ts'
import beautifulMyth from './beautiful-myth.json' with { type: 'json' }
import beautifulMythBeginner from './beautiful-myth-beginner.json' with { type: 'json' }

// 统一曲库入口：新增曲谱时在此目录放入 .ts 或 .json 文件，并在下方数组追加即可（注意保持既有 id 不变）。
export const songs: Song[] = [
  ...classicSongs,
  huguangshengSong,
  breakupSong,
  huguangshengSimpleSong,
  beautifulMyth as unknown as Song,
  beautifulMythBeginner as unknown as Song,
]

export type { Song } from './types.ts'
