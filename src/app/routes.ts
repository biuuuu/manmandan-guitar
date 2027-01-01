export const pathByPage = {
  home: '/',
  practice: '/lesson',
  tools: '/tools',
  library: '/library',
  song: '/library/play',
  training: '/training',
  chords: '/chords',
  chordPractice: '/chords/practice',
  metronome: '/metronome',
  solfege: '/solfege',
  explore: '/explore',
  guide: '/guide',
  clips: '/clips',
} as const
export type Page = keyof typeof pathByPage

// 手机四个栏目平级。子页直接从书签打开时，没有来源记录，按此表返回默认上级。
export const phoneParent = {
  home: null,
  library: null,
  chords: null,
  tools: null,
  practice: 'home',
  training: 'home',
  solfege: 'home',
  explore: 'home',
  song: 'library',
  clips: 'library',
  chordPractice: 'chords',
  metronome: 'tools',
  guide: 'tools',
} as const satisfies Record<Page, Page | null>

export const phoneLabels = {
  home: '练习',
  library: '曲库',
  chords: '和弦',
  tools: '工具',
  guide: '手册',
  practice: '课程',
} as const

export function pageFromLocation(url: string): Page {
  return (Object.keys(pathByPage) as Page[]).find((k) => pathByPage[k] === url) ?? 'home'
}
