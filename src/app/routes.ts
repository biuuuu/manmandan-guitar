export const pathByPage = {
  practice: '/',
  library: '/library',
  song: '/library/play',
  training: '/training',
  chords: '/chords',
  metronome: '/metronome',
  solfege: '/solfege',
  explore: '/explore',
  guide: '/guide',
  clips: '/clips',
} as const
export type Page = keyof typeof pathByPage
export function pageFromLocation(url: string): Page {
  return (Object.keys(pathByPage) as Page[]).find((k) => pathByPage[k] === url) ?? 'practice'
}
