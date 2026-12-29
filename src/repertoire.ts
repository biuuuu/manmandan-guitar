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
} from './music.ts'

// 曲库只使用早期公版谱的主题，移至 C 大调并为木吉他重新安排低音和填弦。版本见说明文档。
export const layers = ['单音旋律', '旋律＋低音', '完整指弹'] as const
export type Song = {
  id: string
  name: string
  detail: string
  focus: string
  source: string
  bpm: number
  bars: string[]
  bass: string[]
}
const starA = ['1-1-5-5-', '6-6-5---', '4-4-3-3-', '2-2-1---']
const starB = ['5-5-4-4-', '3-3-2---']
const joy = ['3-3-4-5-', '5-4-3-2-', '1-1-2-3-']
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
export function arrange(song: Song, layer: number): Lesson {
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
