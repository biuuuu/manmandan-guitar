import type { Lesson, Step } from '../../lib/music.ts'

// 自录片段只存手动输入的弦、品和节拍，不需要录音。播放时沿用课堂的时钟和指板。
export type Clip = { id: string; title: string; division: 1 | 2; steps: Step[] }
export const blankClip = (n: number): Clip => ({
  id: 'clip-' + Date.now(),
  title: '练习片段 ' + n,
  division: 2,
  steps: [],
})
export function clipLesson(clip: Clip): Lesson {
  return { ...clip, intro: '', guide: [], tip: '', target: '', tempo: 48 }
}
