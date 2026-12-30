import type { measureRanges } from './tablature.ts'

export type LoopRange = {
  // 小节从 1 开始，两端都包含。不要持久化切片内的相对游标。
  first: number
  last: number
  every: number
  increment: number
  ceiling: number
}
export type PracticePoint = { cursor: number; loop: LoopRange | null }
export const emptyPoint: PracticePoint = { cursor: 0, loop: null }

export function restorePoint(raw: unknown, measures: ReturnType<typeof measureRanges>): PracticePoint {
  if (!raw || typeof raw !== 'object' || !measures.length) return emptyPoint
  const { cursor, loop } = raw as PracticePoint
  const step = Number.isInteger(cursor) && cursor >= 0 && cursor < measures.at(-1)!.end ? cursor : 0
  if (
    loop &&
    [loop.first, loop.last, loop.every, loop.increment, loop.ceiling].every(Number.isInteger) &&
    loop.first >= 1 &&
    loop.last >= loop.first &&
    loop.last <= measures.length &&
    loop.every >= 0 &&
    loop.every <= 20 &&
    loop.increment >= 1 &&
    loop.increment <= 20 &&
    loop.ceiling >= 30 &&
    loop.ceiling <= 140
  ) {
    const start = measures[loop.first - 1].start
    return { cursor: step >= start && step < measures[loop.last - 1].end ? step : start, loop }
  }
  return { cursor: step, loop: null }
}

export function practiceTempo(bpm: number, lap: number, loop: LoopRange | null) {
  // 只在完整的循环边界加速。手动起速高于上限时，不能反过来降速。
  if (!loop?.every || bpm >= loop.ceiling) return bpm
  return Math.min(loop.ceiling, bpm + Math.floor(lap / loop.every) * loop.increment)
}
