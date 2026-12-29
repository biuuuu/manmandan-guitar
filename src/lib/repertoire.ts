import { catalog } from './chords.ts'
import { scoreDivision, scoreSteps, type ScoreMeasure } from './tablature.ts'
import {
  arpeggio,
  fingerOf,
  left,
  shapes,
  tab,
  type Lesson,
  type Position,
  type ShapeName,
  type Step,
  type Technique,
  type VocalLyric,
} from './music.ts'

// 入门曲库使用早期公版谱主题，移至 C 大调并重新安排低音和填弦；完整指弹谱单独标记调弦、变调夹与来源。
export const layers = ['单音旋律', '旋律＋低音', '完整指弹'] as const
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
  bars: string[]
  bass: string[]
  sections?: Record<number, string>
  fullTab?: boolean
  strumTab?: boolean
  simpleTab?: boolean
  lyrics?: string
  vocalLyrics?: VocalLyric[]
  layerLabels?: readonly [string, string, string]
  layerTips?: readonly [string, string, string]
  score?: ScoreMeasure[]
  // 三套谱共用小节和拍点，各层可以独立编写伴奏与时值。
  scoreLayers?: readonly [ScoreMeasure[], ScoreMeasure[], ScoreMeasure[]]
}
const starA = ['1-1-5-5-', '6-6-5---', '4-4-3-3-', '2-2-1---']
const starB = ['5-5-4-4-', '3-3-2---']
const joy = ['3-3-4-5-', '5-4-3-2-', '1-1-2-3-']

// 胡广生指弹独奏完整版（72 小节，4/4，十六分音符网格，每小节总时值 = 16）。
// 记法：[a|s|/|h]弦:品[+弦:品...][:时值][!]，~ 开头表示延音续写（不重新拨响）。
// a=琶音(arp↑)，s=AM/扫弦(*↑)，/=滑音(sl.)，h=击弦(H)，!=延长音(𝄐)。
const huguangshengBars = [
  // Sheet 1 (m.1–18)
  '5:0 4:2 3:0 2:1:10', // m.1 前奏
  '6:0 2:3 3:0 4:0:10', // m.2
  '5:0 4:2 3:0 2:1:10', // m.3
  '6:0 2:3 3:0 4:0 2:1:4 2:3:4', // m.4
  '5:0+1:0 4:2 3:2 2:1 2:3 /2:5 1:3 1:5', // m.5
  '5:0+1:3 3:0 2:0 1:0 a4:0+3:2+2:3+1:1:8', // m.6（原图 2:2 改为标准 Dm 的 2:3）
  '5:0+2:1 4:2 2:3 1:0 6:0+2:3 4:2 2:1 3:0', // m.7 主歌
  '5:0+3:2 4:2 2:0 3:2 5:0+4:2+3:2+2:1+1:0:8', // m.8
  '5:0+3:2 3:2 2:1 3:2 a5:3+3:0+2:0+1:3 1:3 1:0:4', // m.9
  'a6:1+3:2+2:1 2:1 3:2:4 a6:0+3:0+2:0+1:0 4:2 4:2:4', // m.10
  '5:0+3:2 3:2 2:1 3:2 a5:3+3:0+2:3 1:3 1:0:4', // m.11
  'a5:0+3:5+2:5+1:5 1:5:4 1:3 5:3+1:0 2:3 4:0 3:0:1 1:0:1', // m.12
  '5:3+1:0 1:3 3:0 2:1 6:3+1:3 4:0 3:0 2:1:1 h2:3:1', // m.13
  'a6:0+4:0+3:0+2:0+1:0 1:3 1:3 2:3 4:0+2:1 3:2 4:2 3:0', // m.14
  '6:1+3:2 2:1 4:3 1:0 6:3+1:3 3:0 1:0 1:0', // m.15
  '5:0+1:3 3:2 2:0 3:2 3:2+2:1:8', // m.16
  '5:0+3:2 4:2:1 3:2:1 2:1 3:2 5:3+2:3 1:3 1:0:4', // m.17
  'a6:1+3:2+2:1 2:1 3:2 4:3:1 1:0:1 5:0+1:0 4:2 3:0 4:2', // m.18
  // Sheet 2 (m.19–42)
  '5:0+3:2 4:2:1 3:2:1 2:1 3:2 5:3+2:3 1:3 1:0 3:0', // m.19
  'a5:0+3:5+2:5+1:5 2:5+1:5 2:5+1:5 2:3+1:3 5:3+1:0 2:3 3:0 2:3:1 1:0:1', // m.20
  '5:3+1:0 1:3 5:3+2:1 3:0:1 1:0:1 6:3+2:3 3:0 3:0+2:0 3:0:1 2:3:1', // m.21
  '5:0+2:0+1:0 2:0+1:3:1 2:0+1:3:1 2:0+1:3 2:0+1:3 4:0+3:0 3:2 4:2 3:0', // m.22
  '6:1+3:2 2:1 3:2+2:1 1:0 6:3+2:3 1:0 2:0+1:3 3:0', // m.23
  '5:0+3:2 4:2 2:0 3:2 a5:0+4:2+3:2+2:1+1:0:8', // m.24
  '6:1+3:2+2:1 4:3 s3:2+2:1:4 5:3+3:0+2:3 4:0 s4:0+3:0+2:3:4', // m.25 副歌
  '6:0+2:0+1:0 2:3 s3:0+2:3+1:0 /2:5 5:0+3:2 4:2 s4:2+3:2+2:1:4', // m.26
  '6:1+3:2+2:3 6:1+3:2+2:3 s4:3+3:2+2:3 3:2+2:1 5:3+3:0+2:3 3:0+2:3 s4:0+3:0+2:3 6:3+2:0+1:3', // m.27
  '5:3+2:1+1:0 3:0 s4:2+3:0+2:1 2:3 6:0+2:0+1:0 3:1 s3:1+2:0+1:0 2:0', // m.28
  'a6:1+4:2+3:2+2:1+1:3 /1:5 s3:0+2:0+1:3 1:5 5:3+3:0+2:3 4:0 s3:0+2:0+1:1 1:3', // m.29
  '6:0+3:0+2:3:1 /2:5:1 2:5+1:3 s3:0+2:5+1:3 2:3 5:0+2:1 3:2 s4:2+3:2+2:1:4', // m.30
  '6:1+3:2+2:1 4:3 s4:3+3:2+2:3 1:0 5:3+3:0+2:3 4:0 s4:0+3:0+2:3 3:0+2:3', // m.31
  '5:0+1:0 3:2+2:1 2:3 3:2 5:0+1:0 4:2 3:2 2:1', // m.32 间奏
  'a5:0+3:5+2:5+1:5 3:5 2:5 3:5 a5:0+3:7+2:0+1:7 3:7 2:0 1:3', // m.33
  '5:0+1:0 4:2 3:2 2:1 a6:0+4:0+2:0+1:3 4:2 3:0 4:2', // m.34
  '5:0 4:2 2:1 2:1+1:5 a5:0+3:7+2:0+1:7 2:0:1 1:8:3 1:10', // m.35
  'a4:10+3:10+2:10+1:12 3:10 2:10 2:13 4:0+1:10 3:12 2:12 3:12', // m.36
  '5:3+1:0 4:2 3:0 2:1 6:3+2:3 3:0 2:0 3:0', // m.37
  '5:2 5:3:1 3:0+1:5:1 3:0+1:3 3:0+1:1 a6:0+3:0+2:3+1:0 4:2 2:3 2:1', // m.38
  '5:3:4 2:3 /2:5 6:3+3:0+2:3:4 2:0+1:3:4', // m.39
  'a5:0+3:5+2:5+1:5 3:5 2:5 3:5 a5:0+3:5+2:5+1:5:8', // m.40
  '5:0+3:2 4:2:1 3:2:1 2:1 3:2 5:3+2:3 1:3 1:0:4', // m.41 主歌再现
  '6:1+3:2+2:1 3:2+2:1 3:2 4:3:1 1:0:1 6:0+3:0+2:0 4:2 3:0 4:2', // m.42
  // Sheet 3 (m.43–66)
  '5:0+3:2 4:2:1 3:2:1 2:1 3:2 5:3+2:3 2:3+1:3 2:0+1:0 3:0', // m.43
  'a5:0+3:5+2:5+1:5 2:5+1:5 2:5+1:5 2:3+1:3 5:3+2:0+1:0 2:3 3:0 2:3:1 1:0:1', // m.44
  '5:3+2:0+1:0 1:3 5:3+2:1 3:0:1 1:0:1 6:3+3:0+2:3 3:0 3:0+2:3 3:0:1 2:3:1', // m.45
  '5:0+2:0+1:0 2:0+1:3:1 2:0+1:3:1 2:0+1:3 2:0+1:3 4:0+3:0 3:2 4:2 3:0', // m.46
  '6:1+3:2 3:2+2:1 3:2+2:1 1:0 6:3+2:3 2:0+1:0 2:0+1:3 3:0', // m.47
  '5:0+3:2 4:2 2:0 3:2 2:1 3:2 1:0 3:2', // m.48
  '6:1+3:2+2:1 4:3 s4:3+3:2:4 5:3+3:0+2:3 4:0 s4:0+3:0+2:3 3:0', // m.49 副歌再现
  '6:0+2:0+1:0 2:3 s3:0+2:3+1:0 /2:5 5:0+3:2 4:2 s4:2+3:2+2:1:4', // m.50
  '6:1+3:2+2:3 6:1+3:2+2:3 s4:3+3:2+2:3 3:2+2:1 5:3+3:0+2:3 3:0+2:3 s4:0+3:0+2:3 6:3+2:0+1:3', // m.51
  '5:3+2:1+1:0 3:0 s4:2+3:0+2:1 2:3 6:0+2:0+1:0 3:1 s3:1+2:0+1:0 2:0', // m.52
  'a6:1+4:2+3:2+2:1+1:3 /1:5 s3:0+2:0+1:3 1:5 5:3+3:0+2:3 4:0 s3:0+2:0+1:1 1:3', // m.53
  '6:0+3:0+2:3:1 /2:5:1 2:5+1:3 s3:0+2:5+1:3 2:3 5:0+2:1 3:2 s4:2+3:2+2:1:4', // m.54
  '6:1+3:2+2:1 4:3 s4:3+3:2+2:3 1:0 5:3+3:0+2:3 4:0 s4:0+3:0+2:3 3:0+2:3', // m.55
  '5:0+1:0 4:2+3:2 4:2+3:2+2:0 h2:1 5:0+2:1 3:2 2:0 4:2', // m.56
  'a6:1+4:2+3:2+2:1+1:3 /1:5 s3:0+2:0+1:3 1:5 5:3+3:0+2:3 4:0 s3:0+2:0+1:1 1:3', // m.57
  '6:0+3:0+2:3:1 /2:5:1 2:5+1:3 s3:0+2:5+1:3 2:3 5:0+2:1 3:2 s4:2+3:2+2:1:4', // m.58
  '6:1+3:2+2:1 4:3 s4:3+3:2+2:3 1:0 5:3+3:0+2:3 4:0 s3:0+2:0+1:0 3:0+2:0+1:0', // m.59
  'a5:0+3:0+2:0+1:3 3:2 2:0 3:2 3:2+2:1:8', // m.60
  'a6:1+4:2+3:2+2:1+1:3 /1:5 1:3 1:5 a5:3+3:0+2:3:4 2:1 h2:3', // m.61
  'a5:0+4:0+3:0+2:0+1:0 1:3 1:3 2:3 4:0+2:1 3:2:6', // m.62
  'a6:1+4:2+3:2+2:1 4:3 2:3 1:0 a5:3+3:0+2:3:4 2:3 /2:5', // m.63
  '5:0+3:2 4:2 2:0 3:2 3:2+2:1+1:0:8', // m.64
  '6:1+4:3 5:3 3:2:4 6:3+3:0 5:2 4:0 3:2', // m.65 间奏2（修正原图整小节上移 1 弦错误，恢复为 F → G(9)）
  '5:0+3:2 4:2 2:0 3:2 5:0+3:2 3:2:1 1:1:1 3:2 1:0', // m.66
  // Sheet 4 (m.67–72)
  '6:1+3:2+2:1 4:3 2:1 3:2 5:3+3:0+2:0 4:0 2:0 3:0', // m.67
  '5:0+3:2 4:2 1:0:4 3:2 2:1 2:1 2:1', // m.68
  'a6:1+3:2+2:1+1:0 2:3 3:2 2:1:6 1:0 1:3', // m.69 尾声（注意渐慢符号）
  'a6:3+3:0+2:0+1:3 4:0+1:3 3:0+1:0 2:3 ~2:3:4! ~2:3:2 1:0', // m.70（还原原图：2:3 延至第 4 拍前半，1:0 在第 4 拍后半）
  '6:3+1:3 4:0 2:0 3:0 ~3:0:4! 3:2:4!', // m.71（原图 5:0 修正为与前小节一致的 4:0，贴合 G 和弦）
  '5:3+2:1! 4:2 3:0 2:1 1:0:8', // m.72
]

const huguangshengSections: Record<number, string> = {
  0: '前奏',
  6: '主歌',
  24: '副歌',
  31: '间奏',
  40: '主歌再现',
  48: '副歌再现',
  64: '间奏2',
  68: '尾声',
}

// 不分手的恋爱（C调入门版，高音教编配，59 小节，2/4 拍，85 BPM，不含歌词）。
// 每项表示一小节（8 个十六分音符）：
//   pick:<chord>      前奏/尾奏分解和弦（G69 使用 300000）
//   pickC             第 8 小节 C 和弦带 2 弦 3 品过渡音
//   S:<chord>         标准扫弦 ↓(4) ↓(2) ↓(1) ↑(1)
//   H:<c1>+<c2>       半小节换和弦 ↓(2) ↓(1) ↑(1) ×2
//   R:<chord>         全小节琶音扫弦（长音 8）
//   B:E               第 40 小节 E 和弦过门 ↓(1) ↑(1) ↓(2) ↓(2) ↓(1) ↑(1)
//   hold:Am / tie:Am  第 57–58 小节 Am 长音延续
const breakupBars = [
  // 第 1 页（34 小节）
  'pick:Am',
  'pick:Em',
  'pick:Fmaj7+G69',
  'pick:C',
  'pick:Am',
  'pick:Em',
  'pick:Fmaj7+G69',
  'pickC',
  'S:Am',
  'S:Em',
  'H:Fmaj7+G',
  'S:C',
  'S:Am',
  'S:Em',
  'R:Fmaj7',
  'R:E',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:G',
  // 第 2 页（25 小节）
  'S:Em',
  'S:Am',
  'S:Fmaj7',
  'S:F',
  'S:E',
  'B:E',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:E',
  'hold:Am',
  'tie:Am',
  'pick:Am',
]

const breakupSections: Record<number, string> = {
  0: '前奏',
  8: '扫弦起',
  16: '主歌',
  38: '过渡',
  40: '副歌',
  56: '尾奏',
}

const g69Shape: Position[] = [
  { string: 6, fret: 3, finger: 2 },
  { string: 4, fret: 0, finger: 0 },
  { string: 3, fret: 0, finger: 0 },
  { string: 2, fret: 0, finger: 0 },
]

const extraChordDiagrams: Record<string, { chordShape: string; chordBarre?: Step['chordBarre'] }> = {
  Em7: { chordShape: '020030' },
  'Em/B': { chordShape: 'x22000' },
  G69: { chordShape: '300000' },
  'Bm7/D': { chordShape: 'xx020x' },
  D5: { chordShape: 'xx023x' },
  'D(no5)': { chordShape: 'x54xxx' },
  'D/F#': { chordShape: '2x023x' },
  'C/E': { chordShape: '032010' },
  'G(no5)': { chordShape: 'xxx00x' },
  F: { chordShape: '133211', chordBarre: { fret: 1, from: 6, to: 1 } },
}

function shapeToString(positions: Position[]): string {
  return [6, 5, 4, 3, 2, 1]
    .map((s) => {
      const p = positions.find((n) => n.string === s)
      return p ? String(p.fret) : 'x'
    })
    .join('')
}

function chordDiagram(
  name: string,
  preferExtra = false,
): { chordShape?: string; chordBarre?: Step['chordBarre'] } {
  if (preferExtra && extraChordDiagrams[name]) return extraChordDiagrams[name]
  if (extraChordDiagrams[name]?.chordBarre) return extraChordDiagrams[name]
  if (name in shapes) return { chordShape: shapeToString(shapes[name as ShapeName]) }
  return extraChordDiagrams[name] ?? {}
}

function parseBreakupBar(spec: string, layer: number, section?: string): Step[] {
  const steps: Step[] = []
  const push = (
    notes: Position[],
    len: number,
    extra: Partial<Omit<Step, 'notes' | 'hold'>> = {},
    holdAll = false,
  ) => {
    for (let k = 0; k < len; k++) {
      steps.push({
        notes,
        hold: holdAll || k > 0,
        ...(k === 0 && !holdAll ? extra : {}),
        ...(steps.length === 0 && k === 0 && section ? { section } : {}),
      })
    }
  }
  const strum = (chord: ShapeName, stroke: 'down' | 'up', len: number, technique?: Technique) =>
    push(shapes[chord], len, { chord, ...chordDiagram(chord), stroke, ...(technique ? { technique } : {}) })
  const pickChord = (name: string, order: string, lastLen = 4) => {
    const src = name === 'G69' ? g69Shape : shapes[name as ShapeName]
    const chord = name === 'G69' ? undefined : (name as ShapeName)
    const labelProp = name === 'G69' ? { chordLabel: 'G69' } : {}
    const diagram = chordDiagram(name)
    if (layer === 0) {
      const total = order.length - 1 + lastLen
      push(src, total, { ...(chord ? { chord } : {}), ...labelProp, ...diagram, stroke: 'down' })
      return
    }
    const seq = [...order].map((s) => src.find((p) => p.string === Number(s))!)
    seq.forEach((p, idx) =>
      push([p], idx === seq.length - 1 ? lastLen : 1, {
        ...(chord ? { chord } : {}),
        ...labelProp,
        ...diagram,
      }),
    )
  }

  if (spec === 'pick:Am') pickChord('Am', '54321')
  else if (spec === 'pick:Em') pickChord('Em', '64321')
  else if (spec === 'pick:C') pickChord('C', '54321')
  else if (spec === 'pick:Fmaj7+G69') {
    pickChord('Fmaj7', '4321', 1)
    pickChord('G69', '6432', 1)
  } else if (spec === 'pickC') {
    if (layer === 0) push(shapes.C, 8, { chord: 'C', ...chordDiagram('C'), stroke: 'down' })
    else {
      for (const s of [5, 4, 3, 2])
        push([shapes.C.find((p) => p.string === s)!], 1, { chord: 'C', ...chordDiagram('C') })
      push([shapes.C.find((p) => p.string === 1)!], 2, { chord: 'C', ...chordDiagram('C') })
      push([{ string: 2, fret: 3, finger: 4 }], 2, { chord: 'C', ...chordDiagram('C') })
    }
  } else if (spec.startsWith('S:')) {
    const c = spec.slice(2) as ShapeName
    if (layer === 0) strum(c, 'down', 8)
    else if (layer === 1) {
      strum(c, 'down', 4)
      strum(c, 'down', 2)
      strum(c, 'down', 2)
    } else {
      strum(c, 'down', 4)
      strum(c, 'down', 2)
      strum(c, 'down', 1)
      strum(c, 'up', 1)
    }
  } else if (spec.startsWith('H:')) {
    const [a, b] = spec.slice(2).split('+') as [ShapeName, ShapeName]
    for (const c of [a, b]) {
      if (layer === 0) strum(c, 'down', 4)
      else if (layer === 1) {
        strum(c, 'down', 2)
        strum(c, 'down', 2)
      } else {
        strum(c, 'down', 2)
        strum(c, 'down', 1)
        strum(c, 'up', 1)
      }
    }
  } else if (spec.startsWith('R:')) {
    const c = spec.slice(2) as ShapeName
    strum(c, 'down', 8, 'arp')
  } else if (spec === 'B:E') {
    if (layer === 0) strum('E', 'down', 8)
    else if (layer === 1) {
      strum('E', 'down', 4)
      strum('E', 'down', 2)
      strum('E', 'up', 2)
    } else {
      strum('E', 'down', 1)
      strum('E', 'up', 1)
      strum('E', 'down', 2)
      strum('E', 'down', 2)
      strum('E', 'down', 1)
      strum('E', 'up', 1)
    }
  } else if (spec === 'hold:Am') strum('Am', 'down', 8)
  else if (spec === 'tie:Am') push(shapes.Am, 8, { chord: 'Am', stroke: 'down' }, true)
  else throw new Error('Invalid breakup bar: ' + spec)
  return steps
}

// 胡广生弹唱简单版（酷音小伟编配 / 小虎哥制谱，72 小节，4/4 拍，85 BPM，不含歌词）。
// 每小节 8 个八分音符格（division = 2）。
const hgsSimpleBars = [
  // 第 1 页（34 小节）
  'I1', // 1 前奏 Am7
  'I2', // 2 Em7 (020030)
  'I1', // 3 Am7
  'I2', // 4 Em7
  'P:Fmaj7+G', // 5
  'EAm', // 6 Em + Am(q) + rest
  'P:Fmaj7+G', // 7
  'Asus2R', // 8 Asus2 + arp↑Am(q) + rest
  'P:Am+Em', // 9 主歌
  'P:Am+Em', // 10
  'P:Am+Em', // 11
  'P:Fmaj7+G', // 12
  'P:C+G', // 13
  'P:Em+Am', // 14
  'P:Fmaj7+G', // 15
  'A1', // 16 Asus2 + 2:1(q) + rest
  'P:Am+Em', // 17
  'P:Am+Em', // 18
  'P:Am+Em', // 19
  'P:Fmaj7+G', // 20
  'P:C+G', // 21
  'P:Em+Am', // 22
  'P:Fmaj7+G', // 23
  'A1', // 24 Asus2
  'P:Fmaj7+G', // 25 副歌
  'P:Em+Am', // 26
  'P:Fmaj7+G', // 27
  'C1', // 28 C + 1:0(q) + rest
  'P:Fmaj7+G', // 29
  'P:Em+Am', // 30
  'P:Fmaj7+G', // 31
  'A1', // 32 Asus2
  'P:Am+Em', // 33 间奏
  'P:Am+Em', // 34
  // 第 2 页（38 小节）
  'P:Am+Em', // 35
  'P:Fmaj7+G', // 36
  'P:C+Em/B', // 37
  'P:Em+Am', // 38
  'P:Fmaj7+G', // 39
  'A1', // 40 Asus2
  'P:Am+Em', // 41 主歌再现
  'P:Am+Em', // 42
  'P:Am+Em', // 43
  'P:Fmaj7+G', // 44
  'P:C+G', // 45
  'P:Em+Am', // 46
  'P:Fmaj7+G', // 47
  'Am1', // 48 Am + 1:0(q) + rest
  'P:Fmaj7+G', // 49 副歌再现
  'P:Em+Am', // 50
  'P:Fmaj7+G', // 51
  'C1', // 52 C
  'P:Fmaj7+G', // 53
  'P:Em+Am', // 54
  'P:Fmaj7+G', // 55
  'Am1', // 56 Am
  'P:Fmaj7+G', // 57
  'P:Em+Am', // 58
  'P:Fmaj7+G', // 59
  'A1', // 60 Asus2
  'P:Fmaj7+G', // 61
  'P:Em+Am', // 62
  'P:Fmaj7+G', // 63
  'Am1', // 64 Am
  'P:Fmaj7+G', // 65
  'P:Em+Am', // 66
  'P:Fmaj7+G', // 67
  'A1', // 68 Asus2（尾奏前）
  'EndF', // 69 尾奏 Fmaj7
  'EndG', // 70 G
  'P:Em+G', // 71
  'EndC', // 72 C
]

const hgsSimpleSections: Record<number, string> = {
  0: '前奏',
  8: '主歌',
  24: '副歌',
  32: '间奏',
  40: '主歌再现',
  48: '副歌再现',
  68: '尾奏',
}

// 逐小节人声简谱歌词（0-based bar，at 为八分音符格坐标 0–7.5），保留休止拍与十六分起唱的准确位置。
const atLyrics = (bar: number, ...items: [number, string][]): VocalLyric[] =>
  items.map(([at, text]) => ({ bar, at, text }))

const hgsVerseTail = (offset: number): VocalLyric[] => [
  ...atLyrics(offset, [0, '桥'], [1, '上'], [2, '走'], [3, '的'], [4, '哪'], [5, '一'], [6, '句']),
  ...atLyrics(offset + 1, [0, '我'], [1, '没'], [2, '到'], [3.5, '你'], [4, '别'], [5, '起'], [6, '韵']),
  ...atLyrics(offset + 2, [0, '你'], [1, '就'], [2, '把'], [3, '头'], [4, '转'], [5, '过'], [6, '去']),
  ...atLyrics(offset + 3, [0, '莫'], [1, '给'], [2, '我'], [3, '消'], [4, '息'], [7, '我']),
  ...atLyrics(offset + 4, [0, '欠'], [1, '你'], [2, '啥'], [3.5, '子'], [4, '嘛'], [7.5, '我']),
  ...atLyrics(
    offset + 5,
    [0, '啥'],
    [1, '子'],
    [1.5, '都'],
    [2, '不'],
    [3, '欠'],
    [4, '你'],
    [5, '的'],
    [7, '你'],
  ),
  ...atLyrics(offset + 6, [0, '问'], [1, '我'], [2, '真'], [3, '哩'], [4, '迈'], [6, '真'], [7, '哩']),
]

const hgsChorusBlock = (offset: number): VocalLyric[] => [
  ...atLyrics(offset, [0, '走'], [2, '走'], [4, '停'], [6, '停']),
  ...atLyrics(offset + 1, [0, '不'], [1, '如'], [3, '定'], [4, '定']),
  ...atLyrics(offset + 2, [0, '凄'], [1, '凄'], [2, '切'], [3, '切'], [4, '说'], [5, '句'], [6, '谢']),
  ...atLyrics(offset + 3, [0, '谢']),
]

const hgsWaitBlock = (offset: number): VocalLyric[] => [
  ...atLyrics(offset, [0, '等'], [4, '等']),
  ...atLyrics(offset + 1, [0, '不'], [1, '必'], [3, '等'], [4, '等']),
  ...atLyrics(offset + 2, [0, '等'], [4, '等'], [6, '别'], [7, '等']),
  ...atLyrics(offset + 3, [1, '等']),
]

const hgsSimpleLyrics: VocalLyric[] = [
  // 第 9–16 小节（主歌第一段）
  ...atLyrics(8, [0, '一'], [1, '个'], [2, '乌'], [3, '的'], [4, '黑'], [5, '团'], [6, '团']),
  ...atLyrics(9, [0, '高'], [1, '高'], [2, '哩'], [4, '哑'], [5, '哑'], [6, '哩']),
  ...atLyrics(10, [0, '两'], [1, '个'], [2, '魂'], [3, '喘'], [4, '着'], [5, '粗'], [6, '气']),
  ...atLyrics(11, [0, '烟'], [1, '尘'], [3, '四'], [4, '起'], [7.5, '你']),
  ...atLyrics(12, [0, '认'], [0.5, '得'], [3, '我'], [4, '吗'], [7, '跟'], [7.5, '我']),
  ...atLyrics(13, [0, '说'], [1, '那'], [2, '么'], [3, '多'], [4, '句'], [7, '你']),
  ...atLyrics(14, [0, '要'], [1, '哩'], [3, '尊'], [4, '严'], [6, '我'], [7, '熟']),
  ...atLyrics(15, [1, '悉']),
  // 第 17–32 小节（主歌后半 + 副歌 + 等等）
  ...hgsVerseTail(16),
  ...hgsChorusBlock(24),
  ...hgsWaitBlock(28),
  // 第 41–61 小节（主歌再现 + 副歌再现 + 两次等等 + 啊）
  ...hgsVerseTail(40),
  ...hgsChorusBlock(48),
  ...hgsWaitBlock(52),
  ...hgsWaitBlock(56),
  ...atLyrics(60, [0, '啊…']),
  // 第 68–72 小节（尾奏）
  ...atLyrics(67, [6, '下'], [7, '个']),
  ...atLyrics(68, [0, '清'], [1, '明'], [6, '我'], [7, '去']),
  ...atLyrics(69, [0, '音'], [1, '书'], [2, '祭'], [3, '你']),
  ...atLyrics(70, [0, '还'], [1, '听'], [7, '还']),
  ...atLyrics(71, [0, '静']),
]

const em7AltShape: Position[] = [
  { string: 6, fret: 0, finger: 0 },
  { string: 5, fret: 2, finger: 2 },
  { string: 4, fret: 0, finger: 0 },
  { string: 3, fret: 0, finger: 0 },
  { string: 2, fret: 3, finger: 4 },
  { string: 1, fret: 0, finger: 0 },
]
const emOverBShape: Position[] = [
  { string: 5, fret: 2, finger: 1 },
  { string: 4, fret: 2, finger: 2 },
  { string: 3, fret: 0, finger: 0 },
  { string: 2, fret: 0, finger: 0 },
  { string: 1, fret: 0, finger: 0 },
]

function simpleShapeOf(name: string): { notes: Position[]; meta: Partial<Step> } {
  if (name === 'Em7') return { notes: em7AltShape, meta: { chordLabel: 'Em7', ...chordDiagram('Em7', true) } }
  if (name === 'Em/B')
    return { notes: emOverBShape, meta: { chordLabel: 'Em/B', ...chordDiagram('Em/B', true) } }
  const chord = name as ShapeName
  return { notes: shapes[chord], meta: { chord, ...chordDiagram(chord) } }
}

function parseHgsSimpleBar(spec: string, layer: number, section?: string): Step[] {
  const steps: Step[] = []
  const push = (
    notes: Position[],
    len: number,
    extra: Partial<Omit<Step, 'notes' | 'hold'>> = {},
    holdAll = false,
  ) => {
    for (let k = 0; k < len; k++) {
      steps.push({
        notes,
        hold: holdAll || k > 0,
        ...(k === 0 && !holdAll ? extra : {}),
        ...(steps.length === 0 && k === 0 && section ? { section } : {}),
      })
    }
  }
  const rest = (len: number) => push([{ string: 3, fret: 0 }], len, { rest: true })
  const pickSeq = (name: string, order: string, lastLen = 1) => {
    const { notes: src, meta } = simpleShapeOf(name)
    if (layer === 0) {
      push(src, order.length - 1 + lastLen, { ...meta, stroke: 'down' })
      return
    }
    const seq = [...order].map((s) => src.find((p) => p.string === Number(s))!)
    if (layer === 1) {
      // 保留根音与高音，简化为两拍一组的稀疏骨架。
      push([seq[0]], Math.min(2, order.length - 1 + lastLen), meta)
      const rem = order.length - 1 + lastLen - 2
      if (rem > 0) push([seq[2] ?? seq[1] ?? seq[0]], rem, meta)
      return
    }
    seq.forEach((p, idx) => push([p], idx === seq.length - 1 ? lastLen : 1, meta))
  }
  const halfPattern = (name: string) => {
    const root = name === 'Em' || name === 'G' ? '6' : name === 'Fmaj7' ? '4' : '5'
    pickSeq(name, root + '323')
  }

  if (spec === 'I1') {
    if (layer === 0) {
      const { notes, meta } = simpleShapeOf('Am7')
      push(notes, 6, { ...meta, stroke: 'down' })
      rest(2)
    } else {
      const { meta } = simpleShapeOf('Am7')
      pickSeq('Am7', '54', 1)
      push([{ string: 2, fret: 0 }], 1, meta)
      push([{ string: 2, fret: 1 }], 3, meta)
      rest(2)
    }
  } else if (spec === 'I2') {
    if (layer === 0) {
      const { notes, meta } = simpleShapeOf('Em7')
      push(notes, 6, { ...meta, stroke: 'down' })
      rest(2)
    } else {
      pickSeq('Em7', '6234', 3)
      rest(2)
    }
  } else if (spec.startsWith('P:')) {
    const [a, b] = spec.slice(2).split('+')
    halfPattern(a)
    halfPattern(b)
  } else if (spec === 'EAm') {
    const { meta } = simpleShapeOf('Am')
    halfPattern('Em')
    push([shapes.Am[0], shapes.Am[1], shapes.Am[2], shapes.Am[3]].filter(Boolean), 2, {
      ...meta,
      ...(layer === 0 ? { stroke: 'down' as const } : {}),
    })
    rest(2)
  } else if (spec === 'Asus2R') {
    pickSeq('Asus2', '5423')
    push(shapes.Am, 2, { ...simpleShapeOf('Am').meta, technique: 'arp' })
    rest(2)
  } else if (spec === 'A1') {
    const { meta } = simpleShapeOf('Asus2')
    if (layer === 0) {
      push(shapes.Asus2, 6, { ...meta, stroke: 'down' })
      rest(2)
    } else {
      pickSeq('Asus2', '5423')
      push([{ string: 2, fret: 1 }], 2, meta)
      rest(2)
    }
  } else if (spec === 'C1') {
    const { meta } = simpleShapeOf('C')
    if (layer === 0) {
      push(shapes.C, 6, { ...meta, stroke: 'down' })
      rest(2)
    } else {
      pickSeq('C', '5423')
      push([{ string: 1, fret: 0 }], 2, meta)
      rest(2)
    }
  } else if (spec === 'Am1') {
    const { meta } = simpleShapeOf('Am')
    if (layer === 0) {
      push(shapes.Am, 6, { ...meta, stroke: 'down' })
      rest(2)
    } else {
      pickSeq('Am', '5423')
      push([{ string: 1, fret: 0 }], 2, meta)
      rest(2)
    }
  } else if (spec === 'EndF') {
    pickSeq('Fmaj7', '4321', 3)
    rest(2)
  } else if (spec === 'EndG') {
    pickSeq('G', '6421', 3)
    rest(2)
  } else if (spec === 'EndC') {
    pickSeq('C', '54321', 2)
    rest(2)
  } else throw new Error('Invalid hgs simple bar: ' + spec)
  return steps
}

export const songs: Song[] = [
  {
    id: 'star',
    name: '小星星',
    detail: '主题 · 重复音',
    focus: '先在 2 弦 1 品弹两次 Do，再换到 1 弦 3 品弹两次 Sol。',
    source: '莫扎特 K.265 · 1878 年版',
    bpm: 56,
    bars: [...starA, ...starB, ...starB, ...starA],
    bass: ['53', '50', '40', '40', '60', '53', '60', '53', '53', '50', '40', '40'],
    lyrics: '一闪一闪亮晶晶满天都是小星星挂在天上放光明好像许多小眼睛一闪一闪亮晶晶满天都是小星星',
  },
  {
    id: 'joy',
    name: '欢乐颂',
    detail: '主题前半 · 附点节奏',
    focus: '每句收尾留心长短。数到「2 和」里的「和」才拨下一个短音。',
    source: '贝多芬第九交响曲 · 1864 年版',
    bpm: 54,
    bars: [...joy, '3--22---', ...joy, '2--11---'],
    bass: ['53', '60', '50', '60', '53', '60', '50', '40'],
  },
  {
    id: 'brother',
    name: '两只老虎',
    detail: '法国轮唱曲 · 跨弦',
    focus: '第三句的前四个音连着弹，每拍两个。最后一句会用到较低的 3 弦空弦。',
    source: 'Frère Jacques · 1811 年印本',
    bpm: 48,
    bars: ['1-2-3-1-', '1-2-3-1-', '3-4-5---', '3-4-5---', '56543-1-', '56543-1-', '1-g-1---', '1-g-1---'],
    bass: ['53', '50', '53', '60', '60', '53', '50', '53'],
    lyrics: '两只老虎两只老虎跑得快跑得快一只没有眼睛一只没有尾巴真奇怪真奇怪',
  },
  {
    id: 'huguangsheng',
    name: '胡广生',
    detail: '指弹独奏 · Capo 2',
    focus: '副歌 *↑ 可直接扫弦或用 AM 技巧；第 33–36 小节移至高把位；尾声留意延长音 𝄐。',
    source: '任素汐《胡广生》 · 编配：李想（理想音乐工作室）',
    subtitle: '标准调弦 · Capo 2（原曲调）· 72 小节',
    bpm: 80,
    capo: 2,
    division: 4,
    defaultLayer: 2,
    fullTab: true,
    bars: huguangshengBars,
    bass: [],
    vocalLyrics: hgsSimpleLyrics.map((v) => ({ ...v, at: v.at * 2 })),
    sections: huguangshengSections,
  },
  {
    id: 'breakup',
    name: '不分手的恋爱',
    detail: '弹唱伴奏 · 2/4 · Capo 2',
    focus: '原调 D / 选调 C（男生 Capo 2，女生 Capo 5）。先练顺 Am-Em-Fmaj7-C-G-E-F 转换，再跟上十六分扫弦。',
    source: '汪苏泷《不分手的恋爱》 · 高音教 C 调入门版（不含歌词）',
    subtitle: '2/4 拍 · 85 BPM · 男生 Capo 2 / 女生 Capo 5 · 59 小节',
    bpm: 85,
    capo: 2,
    division: 4,
    beatsPerBar: 2,
    defaultLayer: 2,
    strumTab: true,
    layerLabels: ['正拍换和弦', '简化扫弦', '完整弹唱谱'],
    layerTips: [
      '每次换和弦只下扫一下，专心把左手手形按稳。',
      '去掉十六分切分，先用均匀的四分、八分扫弦稳住 2/4 律动。',
      '忠实原谱：↑ 为下扫（粗→细），↓ 为上扫（细→粗），⇪ 为琶音扫弦；G69 按法为 300000。',
    ],
    bars: breakupBars,
    bass: [],
    sections: breakupSections,
  },
  {
    id: 'huguangsheng-simple',
    name: '胡广生（弹唱版）',
    detail: '弹唱伴奏 · 简单版',
    focus: '全部在 0–3 品开放把位、零横按；原调 D / 选调 C（Capo 2 为原调，谱面推荐男 5–7 / 女 0–2 品）。',
    source: '任素汐《胡广生》 · 酷音小伟编配 / 小虎哥制谱【简单版】（含逐拍歌词）',
    subtitle: '4/4 拍 · 85 BPM · 0–3 品开放把位 · 72 小节',
    bpm: 85,
    capo: 2,
    division: 2,
    beatsPerBar: 4,
    defaultLayer: 2,
    simpleTab: true,
    layerLabels: ['正拍换和弦', '根音＋分解', '完整弹唱谱'],
    layerTips: [
      '每次换和弦只下扫一下，先把 Am / Em / Fmaj7 / G / C / Asus2 转换练顺。',
      '保留低音根音与中间音，先抓稳 4/4 的两拍一换和声律动。',
      '忠实简单版分解伴奏；Em7 采用 020030 指法，Em/B 为 x22000，休止符处不拨弦。',
    ],
    bars: hgsSimpleBars,
    bass: [],
    vocalLyrics: hgsSimpleLyrics,
    sections: hgsSimpleSections,
  },
]
// 每格占半拍，横线占时间但不重复触发琴声。三层共用格数，切换时能留在原小节。
const fingering: Record<string, string> = {
  g: '30',
  '1': '21',
  '2': '23',
  '3': '10',
  '4': '11',
  '5': '13',
  '6': '15',
}

const techMap: Record<string, Technique> = {
  a: 'arp',
  s: 'strum',
  '/': 'slide',
  h: 'hammer',
}

function parseFullBar(barText: string, layer: number, section?: string): Step[] {
  const steps: Step[] = []
  let first = true
  for (const raw of barText.trim().split(/\s+/)) {
    let token = raw
    const hold = token.startsWith('~')
    if (hold) token = token.slice(1)
    const fermata = token.endsWith('!')
    if (fermata) token = token.slice(0, -1)
    let technique: Technique | undefined
    if (token[0] in techMap) {
      technique = techMap[token[0]]
      token = token.slice(1)
    }
    const match = token.match(/^((?:\d+:\d+\+)*\d+:\d+)(?::(\d+))?$/)
    if (!match) throw new Error('Invalid tab token: ' + raw)
    const [, notesPart, lenPart] = match
    const len = lenPart ? Number(lenPart) : 2
    const allNotes = notesPart.split('+').map((pair) => {
      const [s, f] = pair.split(':').map(Number)
      return { string: s, fret: f }
    })
    // 高音（弦号最小）作为主旋律，低音（弦号最大）作为根音/低音骨架。
    const ordered = [...allNotes].sort((a, b) => a.string - b.string)
    const notes =
      layer === 0 ? [ordered[0]] : layer === 1 && ordered.length > 2 ? [ordered[0], ordered.at(-1)!] : ordered
    for (let k = 0; k < len; k++) {
      steps.push({
        notes,
        hold: hold || k > 0,
        ...(k === 0 && !hold && technique && (layer === 2 || technique === 'slide' || technique === 'hammer')
          ? { technique }
          : {}),
        ...(k === 0 && !hold && layer === 2 && technique === 'strum' ? { stroke: 'up' as const } : {}),
        ...(first && k === 0 && section ? { section } : {}),
        ...(k === 0 && fermata ? { fermata: true } : {}),
      })
    }
    first = false
  }
  return steps
}

export function arrange(song: Song, layer: number): Lesson {
  const scoreLayer = song.scoreLayers?.[layer]
  const score = scoreLayer ?? song.scoreLayers?.[0] ?? song.score
  if (score) {
    // 整首按最密的一对小节统一决定一行 1 小节或 2 小节，避免翻页/切层后忽宽忽窄。
    const allScores = song.scoreLayers ?? [score]
    const twoBarsPerRow = allScores.every((measures) => {
      for (let i = 0; i < measures.length; i += 2) {
        const pair = (measures[i]?.events.length ?? 0) + (measures[i + 1]?.events.length ?? 0)
        if (pair > 18) return false
      }
      return true
    })
    return {
      id: song.id + '-' + (scoreLayer ? layer : 0),
      title: song.name,
      intro: song.focus,
      guide: [],
      tip: song.source,
      target: '熟悉每句的旋律和换把，再连接相邻小节。',
      tempo: song.bpm,
      capo: song.capo,
      division: scoreDivision,
      beatsPerBar: score[0]?.beats,
      barBeats: score.map((measure) => measure.beats),
      steps: scoreSteps(score).map((step) => {
        const name = step.chordLabel ?? step.chord
        return name && !step.chordShape ? { ...step, ...chordDiagram(name) } : step
      }),
      vocalLyrics: song.vocalLyrics,
      twoBarsPerRow,
    }
  }
  if (song.simpleTab) {
    const steps = song.bars.flatMap((bar, b) => parseHgsSimpleBar(bar, layer, song.sections?.[b]))
    return {
      id: song.id + '-' + layer,
      title: song.name,
      tempo: song.bpm,
      division: song.division ?? 2,
      beatsPerBar: song.beatsPerBar ?? 4,
      capo: song.capo,
      steps,
      guide: [],
      intro: song.focus,
      tip: song.source,
      target: '跟着分解和弦把 72 小节稳定弹完。',
      vocalLyrics: song.vocalLyrics,
    }
  }
  if (song.strumTab) {
    const steps = song.bars.flatMap((bar, b) => parseBreakupBar(bar, layer, song.sections?.[b]))
    return {
      id: song.id + '-' + layer,
      title: song.name,
      tempo: song.bpm,
      division: song.division ?? 4,
      beatsPerBar: song.beatsPerBar ?? 2,
      capo: song.capo,
      steps,
      guide: [],
      intro: song.focus,
      tip: song.source,
      target: '跟着谱子把 59 小节和弦与节奏走顺。',
    }
  }
  if (song.fullTab) {
    const steps = song.bars.flatMap((bar, b) => parseFullBar(bar, layer, song.sections?.[b]))
    return {
      id: song.id + '-' + layer,
      title: song.name,
      tempo: song.bpm,
      division: song.division ?? 4,
      capo: song.capo,
      steps,
      guide: [],
      intro: song.focus,
      tip: song.source,
      target: '跟着谱子从头到尾弹一遍。',
      vocalLyrics: song.vocalLyrics,
    }
  }
  const steps: Step[] = []
  let lyricIndex = 0
  song.bars.forEach((bar, b) => {
    let melody: Position
    let kept: Position[] = []
    for (const [i, symbol] of [...bar].entries()) {
      if (symbol !== '-') {
        melody = tab(fingering[symbol])[0].notes[0]
        const notes = [melody]
        if (i === 0 && layer > 0) {
          const bass = tab(song.bass[b])[0].notes[0]
          // 无名指已按住低音 3 品时，用小指按同品的旋律，避免要求一根手指按两根不相邻的弦。
          if (bass.fret && fingerOf(bass) === fingerOf(melody)) melody.finger = 4
          notes.push(bass)
        }
        // 填入伴奏时仍让上一组音振动，指板需要保留它们的左手按法。
        kept = notes.filter((p) => p.fret)
        const lyric = song.lyrics?.[lyricIndex++]
        steps.push({ notes, ...(lyric ? { lyric } : {}) })
      } else if (layer === 2 && i % 2 && melody!.string !== 3 && !(b === song.bars.length - 1 && i > 4)) {
        steps.push({ notes: [{ string: 3, fret: 0 }], kept })
      } else steps.push({ notes: [melody!], hold: true, kept })
    }
  })
  return {
    id: song.id + '-' + layer,
    title: song.name,
    tempo: song.bpm,
    division: 2,
    steps,
    guide: [],
    intro: song.focus,
    tip: song.source,
    target: '跟着谱子从头到尾弹一遍。',
  }
}
function drill(
  id: string,
  title: string,
  guide: string,
  sequence: string,
  tempo: number,
  division: 1 | 2 = 1,
): Lesson {
  return {
    id,
    title,
    intro: guide,
    steps: tab(sequence),
    division,
    tempo,
    guide: [],
    tip: '',
    target: '完整弹三轮，清楚、放松、不断拍。',
  }
}
export const drills = [
  drill(
    'clean',
    '按弦与放松',
    '在 2 弦上轮流按下和松开食指。每次都听听有没有杂音，再试中指和无名指。',
    '20 21 20 21 20 22 20 23',
    48,
  ),
  drill(
    'walk',
    '四指爬格',
    '从食指到小指依次按 1 到 4 品，回程逐个抬起。指尖靠近品丝，别让掌心夹紧琴颈。',
    '21 22 23 24 24 23 22 21',
    44,
  ),
  drill(
    'cross',
    '换弦不看手',
    '先把右手食指、中指、无名指分别放到 3、2、1 弦。拨完回到原来的弦附近。',
    '30 20 10 20 30 10 20 30',
    54,
  ),
  drill(
    'thumb',
    '拇指换低音',
    '高音保持不变。拇指在 6、5、4、5 弦间移动，其余手指只管 3 弦。',
    '60 30 50 30 40 30 50 30',
    48,
    2,
  ),
  drill(
    'pattern',
    '53231343',
    '第一轮从 5 弦起，第二轮改从 6 弦起。每拍弹两个音，第 4 拍的低音都回到 4 弦。',
    '50 30 20 30 10 30 40 30 60 30 20 30 10 30 40 30',
    52,
    2,
  ),
  drill(
    'sync',
    '双手同步',
    '左手先准备好下一个位置，右手换弦时保持同样的间隔。最后再回到 2 弦。',
    '21 23 10 11 13 11 10 23',
    48,
  ),
  drill(
    'scale-up',
    'C 大调音阶',
    '从 5 弦的 Do 往上弹一个八度。试试把指板切到简谱，边弹边唱。',
    '53 40 42 43 30 32 20 21',
    54,
  ),
  drill(
    'pinch',
    '双音齐拨',
    '拇指和中指先同时拨响，再试拇指和无名指。低音轻一点，让高音更容易听到。',
    '20+50 30 10+40 30 21+50 30 10+60 30',
    44,
    2,
  ),
]
export { chordNames } from './chords.ts'
export function chordLesson(name: ShapeName, pattern: boolean): Lesson {
  const { notes: ps, startNote } = catalog[name]
  const order = pattern ? startNote.string + '3231343' : ps.map((p) => p.string).join('')
  const steps = arpeggio(name, order)
  // 逐弦检查后留出余拍，下一轮仍从第一拍开始。
  while (steps.length < 8) steps.push({ ...steps.at(-1)!, hold: true })
  return {
    id: 'chord-' + name + (pattern ? '-arp' : ''),
    title: name,
    tempo: pattern ? 48 : 56,
    division: pattern ? 2 : 1,
    steps,
    guide: [],
    intro: pattern
      ? '保持手形，照着弦号弹 ' + order + '。'
      : '从 ' + startNote.string + ' 弦向细弦逐根拨。听到闷音时，检查旁边的手指有没有碰到这根弦。',
    tip: '',
    target: '每根弦都能单独弹响。',
  }
}

// 每格占半拍，1 扫响，0 空挥。空挥也要保留这半拍，右手的运动方向才不会错位。
export const strumPatterns = {
  只扫正拍: '10101010',
  上下交替: '11111111',
  留空练习: '10110111',
}
export type StrumPattern = keyof typeof strumPatterns
export function strumLesson(name: ShapeName, pattern: StrumPattern): Lesson {
  const down = shapes[name]
  // 入门上扫只轻带最细的三根弦。先过滤再反转，保留原和弦的弦序。
  const up = down.filter((p) => p.string <= 3).reverse()
  return {
    id: 'chord-' + name + '-strum-' + pattern,
    title: name + ' · ' + pattern,
    tempo: 60,
    division: 2,
    steps: Array.from(strumPatterns[pattern], (hit, i) => ({
      chord: name,
      stroke: i % 2 ? 'up' : 'down',
      notes: i % 2 ? up : down,
      hold: hit === '0',
    })),
    guide: [],
    intro:
      pattern === '上下交替'
        ? '数到数字就下扫，数到「和」就上扫。每拍扫两下，上扫轻一点。'
        : pattern === '只扫正拍'
          ? '数到数字就下扫，数到「和」手往上回，不碰弦。每拍只响一下。'
          : '数到数字手往下，数到「和」手往上。遇到灰格照样挥手，别碰弦。',
    tip: '这是一种常见的四拍子练法。弹歌时按谱上的节奏和箭头来。',
    target: '手腕放松，保持均匀的上下摆动。',
  }
}
export function transitionHint(a: ShapeName, b: ShapeName) {
  const held: string[] = [],
    moves: string[] = []
  for (let i = 1; i <= 4; i++) {
    const from = catalog[a].fingers.find((p) => p.finger === i),
      to = catalog[b].fingers.find((p) => p.finger === i)
    // 横按变为单指时，起点不变也需要调整手形。
    if (from && to && from.where === to.where) held.push(left[i])
    else if (to) moves.push(to.barre ? to.label : left[i] + (from ? '移到' : '按') + to.where)
    else if (from) moves.push(left[i] + '松开')
  }
  return (held.length ? held.join('、') + '不动。' : '') + moves.join('，') + '。'
}
