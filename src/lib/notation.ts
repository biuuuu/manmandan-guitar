import { equal, shapes, type Lesson } from './music.ts'

export type TabStyle = '入门' | '进阶' | '和弦 × 谱'
export const tabPageSizes = [2, 4, 6] as const
export type TabPageSize = (typeof tabPageSizes)[number]
export const plainViews = ['入门', '进阶'] as const
export const chordViews = [...plainViews, '和弦 × 谱'] as const
// 只在和弦手形足以确定全部品位时省略数字，避免把和弦外的旋律音误读成伴奏音。
export function canUseCrosses({ steps }: Lesson) {
  return (
    steps.length > 0 &&
    steps.every(
      ({ chord, notes, stroke }) =>
        chord && !stroke && notes.every((p) => shapes[chord].some((q) => equal(p, q))),
    )
  )
}
export function tabStyleFor(lesson: Lesson, style: TabStyle): TabStyle {
  // 离开和弦练习后，保留进阶节奏，但必须写明每个音的品位。
  return style === '和弦 × 谱' && !canUseCrosses(lesson) ? '进阶' : style
}

// 统一用八分音符作时值单位，原始 step 仍按原课的一拍或半拍计。
export const values = {
  1: { name: '八分音符', beats: '半拍' },
  2: { name: '四分音符', beats: '1 拍' },
  3: { name: '附点四分音符', beats: '1 拍半' },
  4: { name: '二分音符', beats: '2 拍' },
  6: { name: '附点二分音符', beats: '3 拍' },
  8: { name: '全音符', beats: '4 拍' },
} as const
export type Duration = keyof typeof values
export type Beam = 'start' | 'end' | 'flag'
export type NotatedNote = {
  index: number
  attack: number
  span: number
  duration: Duration
  fromTie: boolean
  toTie: boolean
  beam?: Beam
}

function durationAt(offset: number, remaining: number): Duration {
  // 后半拍开始的长音在下一拍拆开，用延音线跨过拍点，读者能看清切分的位置。
  if (offset % 2) return 1
  if (remaining >= 8) return 8
  if (remaining >= 6) return 6
  if (remaining >= 4) return 4
  if (remaining >= 3) return 3
  return remaining === 2 ? 2 : 1
}

export function notate(lesson: Pick<Lesson, 'division' | 'steps'>) {
  const { steps, division } = lesson
  const perBar = 4 * division
  const unit = 2 / division
  const bars: NotatedNote[][] = Array.from({ length: Math.ceil(steps.length / perBar) }, () => [])
  // 连续的 hold 只占时值。若跨小节或需拆分时值，点击续音仍回到最初拨响的那一格。
  for (let attack = 0; attack < steps.length;) {
    let end = attack + 1
    while (end < steps.length && steps[end].hold) end++
    for (let index = attack; index < end;) {
      const offset = index % perBar
      const bar = bars[Math.floor(index / perBar)]
      const duration = durationAt(offset * unit, Math.min(end - index, perBar - offset) * unit)
      const span = duration / unit
      const note: NotatedNote = {
        index,
        attack,
        span,
        duration,
        fromTie: index > attack,
        toTie: index + span < end,
      }
      if (duration === 1) {
        const previous = bar.at(-1)
        if (offset % 2 && previous?.duration === 1) {
          previous.beam = 'start'
          note.beam = 'end'
        } else note.beam = 'flag'
      }
      bar.push(note)
      index += span
    }
    attack = end
  }
  return bars
}
