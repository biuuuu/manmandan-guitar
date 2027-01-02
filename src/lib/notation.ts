import { equal, shapes, type Lesson, type Step, type VocalLyric } from './music.ts'
import { measureRanges, scoreLengths } from './tablature.ts'

export type TabStyle = '入门' | '进阶' | '和弦 × 谱'
export const tabPageSizes = [2, 4, 6] as const
export type TabPageSize = (typeof tabPageSizes)[number]
export const tabDensities = ['compact', 'standard', 'large'] as const
export type TabDensity = (typeof tabDensities)[number]
export const tabDensityLabels: Record<TabDensity, string> = {
  compact: '紧凑',
  standard: '标准',
  large: '大号',
}
export const plainViews = ['入门', '进阶'] as const
export const chordViews = [...plainViews, '和弦 × 谱'] as const

function parseChordShape(shape?: string) {
  if (!shape || !/^[0-9xX]{6}$/.test(shape)) return undefined
  return [...shape].flatMap((f, i) => (f === 'x' || f === 'X' ? [] : [{ string: 6 - i, fret: Number(f) }]))
}

function stepShapeNotes(step: Step) {
  if (step.chordShape) return parseChordShape(step.chordShape)
  if (step.chord && step.chord in shapes) return shapes[step.chord]
  return undefined
}

function isSlurOrSlide(step?: Step) {
  return step?.technique === 'slide' || step?.technique === 'hammer' || step?.technique === 'pull'
}

// 逐起音判断是否属于当前和弦手形内的普通分解拨弦。扫弦、琶音、滑音、击勾弦及其目标音保留品位数字。
export function crossMask({ steps }: Pick<Lesson, 'steps'>): boolean[] {
  const mask = Array<boolean>(steps.length).fill(false)
  let activeShape: { string: number; fret: number }[] | undefined
  let prevAttack: Step | undefined
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]
    if (step.hold) continue
    const explicit = stepShapeNotes(step)
    if (explicit) activeShape = explicit
    const isTechTarget =
      !!prevAttack &&
      !prevAttack.rest &&
      isSlurOrSlide(prevAttack) &&
      step.notes.some((p) => prevAttack!.notes.some((q) => q.string === p.string && q.fret !== p.fret))
    if (
      !step.rest &&
      activeShape &&
      !step.stroke &&
      step.technique !== 'strum' &&
      step.technique !== 'arp' &&
      !isSlurOrSlide(step) &&
      !isTechTarget &&
      step.notes.length > 0 &&
      !step.notes.some((p) => p.unknownFret || p.harmonic) &&
      step.notes.every((p) => activeShape!.some((q) => equal(p, q)))
    ) {
      mask[i] = true
    }
    if (!step.rest) prevAttack = step
  }
  return mask
}

// 纯和弦练习全曲可用 ×；含高把位横按与扫弦/技巧的弹唱伴奏在绝大多数分解拨弦都匹配和弦手形时也允许切换。
export function canUseCrosses(lesson: Pick<Lesson, 'steps'>) {
  const { steps } = lesson
  if (!steps.length) return false
  const mask = crossMask(lesson)
  let totalPick = 0
  let matchPick = 0
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]
    if (step.hold || step.rest || step.stroke || step.technique === 'strum' || step.technique === 'arp')
      continue
    totalPick++
    if (mask[i]) matchPick++
  }
  if (!totalPick) return false
  const pure = steps.every((s, i) => s.hold || s.rest || (!s.stroke && mask[i]))
  return pure || (matchPick >= 4 && matchPick / totalPick >= 0.75)
}
export function tabStyleFor(lesson: Lesson, style: TabStyle): TabStyle {
  // 离开和弦练习后，保留进阶节奏，但必须写明每个音的品位。
  return style === '和弦 × 谱' && !canUseCrosses(lesson) ? '进阶' : style
}

// 统一用八分音符作时值单位（十六分音符记为 0.5），原始 step 仍按原课的拍或细分格计。
const tripletDuration = 0.6666666666666666
const quarterTripletDuration = 1.3333333333333333
export const values = {
  0.25: { name: '三十二分音符', beats: '八分之一拍' },
  0.5: { name: '十六分音符', beats: '四分之一拍' },
  [tripletDuration]: { name: '八分三连音', beats: '三分之一拍' },
  [quarterTripletDuration]: { name: '四分三连音', beats: '三分之二拍' },
  1: { name: '八分音符', beats: '半拍' },
  1.5: { name: '附点八分音符', beats: '四分之三拍' },
  2: { name: '四分音符', beats: '1 拍' },
  3: { name: '附点四分音符', beats: '1 拍半' },
  4: { name: '二分音符', beats: '2 拍' },
  6: { name: '附点二分音符', beats: '3 拍' },
  8: { name: '全音符', beats: '4 拍' },
} as const
export type Duration = keyof typeof values
export type Beam = 'start' | 'middle' | 'end' | 'flag'
export type NotatedNote = {
  index: number
  attack: number
  span: number
  duration: Duration
  fromTie: boolean
  toTie: boolean
  beam?: Beam
  beam16?: 'start' | 'end' | 'left' | 'right' | 'flag'
  beam32?: NotatedNote['beam16']
  tuplet?: 'start' | 'middle' | 'end'
}

// 内部用十六分音符（每拍 4 格、每小节 16 格）对齐，兼容 1、2、4 细分。
function sixteenthsAt(offset: number, remaining: number): number {
  if (offset % 2 === 1) return 1
  if (offset % 4 === 2) return remaining >= 2 ? 2 : 1
  if (remaining >= 16) return 16
  if (remaining >= 12) return 12
  if (remaining >= 8) return 8
  if (remaining >= 6) return 6
  if (remaining >= 4) return 4
  if (remaining >= 3) return 3
  return remaining >= 2 ? 2 : 1
}

type Timing = Pick<Lesson, 'division' | 'steps' | 'beatsPerBar' | 'barBeats'>

function notateScore(lesson: Timing) {
  const { steps, division } = lesson
  let attack = 0
  return measureRanges(lesson).map(({ start, end }) => {
    const notes: NotatedNote[] = []
    for (let index = start; index < end;) {
      const step = steps[index]
      const length = step.writtenLength
      if (!length) throw new Error('每个原谱事件都需要标记符号时值。')
      const span = scoreLengths[length]
      if (!step.hold || index === 0) attack = index
      notes.push({
        index,
        attack,
        span,
        duration:
          length === 't8'
            ? tripletDuration
            : length === 't4'
              ? quarterTripletDuration
              : ((span / 12) as Duration),
        fromTie: !!step.hold,
        toTie: !!steps[index + span]?.hold && !!steps[index + span]?.writtenLength,
      })
      index += span
    }
    // 只把同拍内相邻的短音连梁。三连音沿用八分符梁，并额外标出三音一组。
    const beatOf = (note: NotatedNote) => Math.floor((note.index - start) / division)
    const short = (note?: NotatedNote) => !!note && note.duration <= 1 && !steps[note.index].rest
    for (const [i, note] of notes.entries()) {
      if (!short(note)) continue
      const prev = notes[i - 1]
      const next = notes[i + 1]
      const left = short(prev) && beatOf(prev) === beatOf(note)
      const right = short(next) && beatOf(next) === beatOf(note)
      note.beam = left ? (right ? 'middle' : 'end') : right ? 'start' : 'flag'
      if (note.duration === tripletDuration)
        note.tuplet =
          (note.index - start) % division === 0
            ? 'start'
            : (note.index - start + note.span) % division === 0
              ? 'end'
              : 'middle'
      for (const [limit, level] of [
        [0.5, 'beam16'],
        [0.25, 'beam32'],
      ] as const) {
        if (note.duration > limit) continue
        if (right && next.duration <= limit) note[level] = 'start'
        else if (left && prev.duration <= limit) note[level] = 'end'
        else note[level] = !left && !right ? 'flag' : left ? 'left' : 'right'
      }
    }
    // 四分三连音三音跨两拍，不能按单拍内的八分符梁逻辑分组。
    for (let i = 0; i + 2 < notes.length; i++) {
      if (notes.slice(i, i + 3).every((note) => steps[note.index].writtenLength === 't4')) {
        notes[i].tuplet = 'start'
        notes[i + 1].tuplet = 'middle'
        notes[i + 2].tuplet = 'end'
        i += 2
      }
    }
    return notes
  })
}

export function notate(lesson: Timing) {
  if (lesson.barBeats) return notateScore(lesson)
  const { steps, division } = lesson
  const perBar = (lesson.beatsPerBar ?? 4) * division
  const sixteenthUnit = 4 / division
  const bars: NotatedNote[][] = Array.from({ length: Math.ceil(steps.length / perBar) }, () => [])
  // 连续的 hold 只占时值。若跨小节或需拆分时值，点击续音仍回到最初拨响的那一格。
  for (let attack = 0; attack < steps.length;) {
    let end = attack + 1
    while (end < steps.length && steps[end].hold) end++
    for (let index = attack; index < end;) {
      const offset = index % perBar
      const bar = bars[Math.floor(index / perBar)]
      const units = sixteenthsAt(
        offset * sixteenthUnit,
        Math.min(end - index, perBar - offset) * sixteenthUnit,
      )
      const duration = (units / 2) as Duration
      const span = units / sixteenthUnit
      const note: NotatedNote = {
        index,
        attack,
        span,
        duration,
        fromTie: index > attack,
        toTie: index + span < end,
      }
      bar.push(note)
      index += span
    }
    attack = end
  }
  // 按拍内分组生成单杠（八分/十六分共用主符杠）和双杠（连续十六分副符杠）。
  for (const bar of bars) {
    let gStart = 0
    while (gStart < bar.length) {
      const first = bar[gStart]
      if (first.duration !== 0.5 && first.duration !== 1) {
        gStart++
        continue
      }
      const beat = Math.floor((first.index % perBar) / division)
      let gEnd = gStart + 1
      while (gEnd < bar.length) {
        const next = bar[gEnd]
        const nextBeat = Math.floor((next.index % perBar) / division)
        if ((next.duration !== 0.5 && next.duration !== 1) || nextBeat !== beat) break
        gEnd++
      }
      const count = gEnd - gStart
      if (count === 1) {
        first.beam = 'flag'
        if (first.duration === 0.5) first.beam16 = 'flag'
      } else {
        for (let k = 0; k < count; k++) {
          const note = bar[gStart + k]
          note.beam = k === 0 ? 'start' : k === count - 1 ? 'end' : 'middle'
          if (note.duration === 0.5) {
            const prevIs16 = k > 0 && bar[gStart + k - 1].duration === 0.5
            const nextIs16 = k < count - 1 && bar[gStart + k + 1].duration === 0.5
            if (nextIs16) note.beam16 = 'start'
            else if (prevIs16) note.beam16 = 'end'
            else note.beam16 = k === 0 ? 'right' : 'left'
          }
        }
      }
      gStart = gEnd
    }
  }
  return bars
}

// 先给最短的音留出一个品号的宽度，再按时值分配余下空间。只改变谱面排版，
// 独立歌词轨也通过同一组间距映射，避免紧凑排版后歌词和起音错位。
export function fitMeasure(notes: NotatedNote[], width: number) {
  const widths: number[] = []
  let available = width
  let ticks = notes.reduce((sum, n) => sum + n.span, 0)
  const minimum = Math.min(24, width / notes.length)
  const order = notes.map((_, i) => i).sort((a, b) => notes[a].span - notes[b].span)
  for (const i of order) {
    const span = notes[i].span
    widths[i] = Math.max(minimum, (available * span) / ticks)
    ticks -= span
    available -= widths[i]
  }
  function position(at: number) {
    let x = 0
    for (const [i, note] of notes.entries()) {
      if (at < note.span) return (x + (widths[i] * at) / note.span) / width
      x += widths[i]
      at -= note.span
    }
    return 1
  }
  const anchor = Math.min(14, ...widths.map((w) => w / 2))
  // 歌词有独立节奏。先为后续文字预留空间，再从左到右尽量贴近实际起音点。
  function lyricCenters(items: VocalLyric[]) {
    const sizes = items.map(({ text }) => text.length * (width < 300 ? 11 : 13) + 1)
    let remaining = sizes.reduce((sum, n) => sum + n, 0)
    let edge = 0
    return items.map(({ at }, i) => {
      const half = sizes[i] / 2
      const center = Math.min(width - remaining + half, Math.max(edge + half, anchor + position(at) * width))
      remaining -= sizes[i]
      edge = center + half
      return center / width
    })
  }
  return { widths, anchor, digit: Math.max(11, minimum - 5), lyricCenters }
}
