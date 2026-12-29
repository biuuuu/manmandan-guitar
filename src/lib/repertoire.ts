import { catalog } from './chords.ts'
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
  defaultLayer?: 0 | 1 | 2
  bars: string[]
  bass: string[]
  sections?: Record<number, string>
  fullTab?: boolean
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
  '5:0+1:3 3:0 2:0 1:0 a4:0+3:2+2:2+1:1:8', // m.6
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
  '5:1+3:3 4:3 2:2:4 5:3+2:0 4:2 3:0 2:2', // m.65 间奏2
  '5:0+3:2 4:2 2:0 3:2 5:0+3:2 3:2:1 1:1:1 3:2 1:0', // m.66
  // Sheet 4 (m.67–72)
  '6:1+3:2+2:1 4:3 2:1 3:2 5:3+3:0+2:0 4:0 2:0 3:0', // m.67
  '5:0+3:2 4:2 1:0:4 3:2 2:1 2:1 2:1', // m.68
  'a6:1+3:2+2:1+1:0 2:3 3:2 2:1:6 1:0 1:3', // m.69 尾声（注意渐慢符号）
  'a6:3+3:0+2:0+1:3 4:0+1:3 3:0+1:0 2:3 ~2:3:4! 1:0:4', // m.70（原谱第 3 拍连音线多印一次 (3)，整理为 1 拍延长音）
  '6:3+1:3 5:0 2:0 3:0 ~3:0:4! 3:2:4!', // m.71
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
  },
  {
    id: 'largo',
    name: '自新大陆',
    detail: '慢板片段 · 让音延长',
    focus: '听清第一拍后的留白。长音时左手别急着松，最后一个音留足四拍。',
    source: '德沃夏克第九交响曲 · 1894 年版',
    bpm: 50,
    bars: ['3--55---', '3--21---', '2--35--3', '2-------', '3--55---', '3--21---', '2--32--1', '1-------'],
    bass: ['53', '50', '40', '40', '53', '50', '40', '53'],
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
    sections: huguangshengSections,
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
    }
  }
  const steps: Step[] = []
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
        steps.push({ notes })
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
