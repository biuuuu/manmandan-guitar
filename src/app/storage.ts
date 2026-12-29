import type { Display } from '../components/Board'
import { blankClip, type Clip } from '../features/clips/Clip'
import { initialStudy } from '../features/workshop/Workshop'
import { defaults, type Prefs } from '../hooks/player'
import { lessons, shapes, type ShapeName } from '../lib/music'
import { defaultMetronome, type MetronomeSettings } from '../lib/rhythm'
import { initialSinging } from '../lib/solfege'

export const fmt = (v: number) => String(v).padStart(2, '0')
export const day = () => new Date().toDateString()

export type Saved = {
  study: typeof initialStudy
  singing: typeof initialSinging
  index: number
  done: string[]
  mode: Display
  times: Record<string, number>
  prefs: Prefs
  metronome: MetronomeSettings
  tempos: Record<string, number>
  clips: Clip[]
  clipIndex: number
}

export const STORAGE_KEY = 'manmandan:practice:v1'

export const initial: Saved = {
  study: initialStudy,
  singing: initialSinging,
  index: 0,
  done: [],
  mode: '指法',
  times: {},
  prefs: defaults,
  metronome: defaultMetronome,
  tempos: {},
  clips: [blankClip(1)],
  clipIndex: 0,
}

type StoredStudy = Partial<typeof initialStudy> & {
  bookChord?: ShapeName
  first?: ShapeName
  pattern?: boolean
  part?: number
}

export function load(): Saved {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as
      (Omit<Saved, 'study'> & { study?: StoredStudy }) | null
    if (data && lessons[data.index] && Array.isArray(data.done)) {
      // 兼容旧的专项训练记录。转换模式恢复原来的两只手形，单和弦练习沿用最后的选择。
      const { bookChord, first, part, pattern, ...study } = data.study ?? {}
      const previous = part === 2 ? first : part === 1 ? study.chord : bookChord
      const selected = previous ?? study.chord ?? initialStudy.chord
      const chord = Object.hasOwn(shapes, selected) ? selected : initialStudy.chord
      const chordMode = study.chordMode ?? (part === 2 ? '和弦转换' : pattern ? '分解和弦' : '逐弦检查')
      const second = study.second ?? initialStudy.second
      return {
        ...initial,
        ...data,
        study: {
          ...initialStudy,
          ...study,
          chord,
          chordMode,
          second:
            Object.hasOwn(shapes, second) && (chordMode !== '和弦转换' || second !== chord)
              ? second
              : chord === 'Am'
                ? 'C'
                : 'Am',
        },
        singing: { ...initialSinging, ...data.singing },
        metronome: { ...defaultMetronome, ...data.metronome },
        prefs: { ...defaults, ...data.prefs },
      }
    }
  } catch {
    /* 浏览器禁用本地存储时，仍允许本次练习。 */
  }
  return initial
}
