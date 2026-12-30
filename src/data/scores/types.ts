import type { ScoreMeasure } from '../../lib/tablature.ts'
import type { VocalLyric } from '../../lib/music.ts'

export type Song = {
  id: string
  name: string
  detail: string
  focus: string
  source: string
  subtitle?: string
  bpm: number
  capo?: number
  division?: 2 | 4
  beatsPerBar?: 2 | 4
  defaultLayer?: 0 | 1 | 2
  fullTab?: boolean
  strumTab?: boolean
  simpleTab?: boolean
  layerLabels?: readonly [string, string, string]
  layerTips?: readonly [string, string, string]
  bars: string[]
  bass: string[]
  lyrics?: string
  vocalLyrics?: VocalLyric[]
  sections?: Record<number, string>
  score?: ScoreMeasure[]
  // 三套谱共用小节和拍点，各层可以独立编写伴奏与时值。
  scoreLayers?: readonly [ScoreMeasure[], ScoreMeasure[], ScoreMeasure[]]
}
