import { cScale, pitch, type Lesson } from './music.ts'
import { centsBetween } from './listening.ts'

export const modes = ['音阶跟练', '看音认唱名', '指板找音', '听音辨唱名', '听音记忆', '跟唱校音'] as const
export const ranges = ['三个音', '五个音', '完整音阶'] as const
export const directions = ['上行', '下行', '往返', '跳进'] as const
export const prompts = ['看音名', '看简谱', '看指板'] as const
export const lengths = ['记 2 个', '记 3 个', '记 4 个'] as const
type Mode = (typeof modes)[number]
type Range = (typeof ranges)[number]
type Direction = (typeof directions)[number]
type Prompt = (typeof prompts)[number]
type Length = (typeof lengths)[number]
export const initialSinging = {
  mode: '音阶跟练' as Mode,
  range: '完整音阶' as Range,
  direction: '上行' as Direction,
  prompt: '看音名' as Prompt,
  length: '两个音' as Length,
  loop: false,
  beginnerNames: true,
  advancedNames: false,
  answered: 0,
  correct: 0,
  best: 0,
}
export type Singing = typeof initialSinging
export const degrees = cScale.map((pos, i) => ({ ...pitch(pos), pos, i }))
export function notesInRange(range: Range, mode: Mode) {
  // 选唱名时两个 Do 会产生两个完全相同的选项。只让音阶与指定音高的找音题包含 C4。
  const full = mode === '音阶跟练' || mode === '指板找音' ? 8 : 7
  return degrees.slice(0, range === '三个音' ? 3 : range === '五个音' ? 5 : full)
}
export function scaleLesson(range: Range, direction: Direction): Lesson {
  const scale = notesInRange(range, '音阶跟练')
  const back = [...scale].reverse()
  const order =
    direction === '上行'
      ? scale
      : direction === '下行'
        ? back
        : direction === '往返'
          ? [...scale, ...back.slice(1)]
          : scale.slice(0, -2).flatMap((d, i) => [d, scale[i + 2]])
  return {
    id: 'scale-' + range + direction,
    title: '音阶跟练',
    tempo: 60,
    division: 1,
    steps: order.map((d) => ({ notes: [d.pos] })),
    intro: '按顺序点音，边弹边唱。',
    guide: [],
    target: '把唱名和琴弦的位置对应起来。',
    tip: '',
  }
}
export const roundSize = 8
export function questions({ mode, range, length }: Singing): number[][] {
  const pool = notesInRange(range, mode).map((d) => d.i)
  const size = mode === '听音记忆' ? lengths.indexOf(length) + 2 : 1
  let bag: number[] = []
  let previous = -1
  // 每轮让每个音都有练习机会，跨组也避免连续抽到同一音。
  return Array.from({ length: roundSize }, () =>
    Array.from({ length: size }, (_, i) => {
      if (!bag.length) bag = [...pool]
      const choices = (i === 0 ? bag : pool).filter((n) => n !== previous)
      const available = choices.length ? choices : pool.filter((n) => n !== previous)
      const next = available[Math.floor(Math.random() * available.length)]
      if (i === 0) bag = bag.filter((n) => n !== next)
      previous = next
      return next
    }),
  )
}

// 唱歌可以移高或移低整八度。折回到最近的同名音后，偏差仍以音分显示。
export function singingOffset(hz: number, target: number) {
  const offset = centsBetween(hz, target)
  return offset - 1200 * Math.round(offset / 1200)
}
