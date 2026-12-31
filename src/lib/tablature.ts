import type { Lesson, Step, WrittenLength } from './music.ts'

export type ScoreMeasure = {
  beats: 2 | 3 | 4
  events: (Omit<Step, 'writtenLength'> & { length: WrittenLength })[]
}

// 每拍 24 格能同时整除三连音和三十二分音符，谱面和播放器共用同一时间轴。
export const scoreDivision = 24
export const scoreLengths: Record<WrittenLength, number> = {
  '1': 96,
  '2': 48,
  '4': 24,
  '8': 12,
  '16': 6,
  '32': 3,
  d2: 72,
  d4: 36,
  d8: 18,
  t8: 8,
  t4: 16,
}

export function measureRanges(lesson: Pick<Lesson, 'steps' | 'division' | 'beatsPerBar' | 'barBeats'>) {
  const { division, steps, barBeats, beatsPerBar = 4 } = lesson
  const meters =
    barBeats ?? Array.from({ length: Math.ceil(steps.length / (beatsPerBar * division)) }, () => beatsPerBar)
  let start = 0
  return meters.map((beats) => {
    const end = Math.min(start + beats * division, steps.length)
    const range = { start, end, beats }
    start = end
    return range
  })
}

export function measureBeatMap(
  lesson: Pick<Lesson, 'steps' | 'division' | 'beatsPerBar' | 'barBeats' | 'barMeters'>,
) {
  return measureRanges(lesson).flatMap(({ beats }, index) => {
    const meter = lesson.barMeters?.[index] ?? beats
    // 弱起发生在小节末尾：2/4 的一拍弱起应是第 2 拍，而不是强拍。
    return Array.from({ length: beats }, (_, beat) => ({ beat: meter - beats + beat, beats: meter }))
  })
}

export function scoreSteps(measures: ScoreMeasure[]): Step[] {
  return measures.flatMap(({ events }) =>
    events.flatMap(({ length, ...step }) => [
      { ...step, writtenLength: length },
      ...Array.from({ length: scoreLengths[length] - 1 }, () => ({
        notes: step.notes,
        hold: true,
        ...(step.rest ? { rest: true } : {}),
      })),
    ]),
  )
}
