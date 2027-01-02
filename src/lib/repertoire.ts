import { catalog } from './chords.ts'
import type { ScoreDoc } from '../data/scores/schema.ts'
import { scoreDivision, scoreLengths } from './tablature.ts'
import { arpeggio, left, shapes, tab, type Lesson, type ShapeName, type Step } from './music.ts'

// 入门曲库全部统一为 ScoreDoc v1 JSON（src/data/scores/）；此处仅负责统一排谱、基本功与和弦练习生成。
export type { ScoreDoc }

// 若新增 JSON 省略了 chord.shape，则自动从内置和弦库补全迷你指法图与横按。
function chordDiagram(name: string): Pick<Step, 'chordShape' | 'chordBarre'> {
  if (!(name in shapes)) return {}
  const entry = catalog[name as ShapeName]
  const shape = [6, 5, 4, 3, 2, 1]
    .map((s) => {
      const p = entry.notes.find((n) => n.string === s)
      return p ? String(p.fret) : 'x'
    })
    .join('')
  const barre = entry.fingers.find((f) => f.barre)
  return {
    chordShape: shape,
    ...(barre ? { chordBarre: { fret: barre.fret, from: barre.start, to: barre.end } } : {}),
  }
}

export function arrange(song: ScoreDoc, layerIndex: number): Lesson {
  const layer = song.layers[layerIndex] ?? song.layers[0]

  const steps: Step[] = layer.measures.flatMap((measure) => {
    const measureSteps: Step[] = []
    measure.events.forEach((ev, idx) => {
      const span = scoreLengths[ev.length]
      const chordName = ev.chord?.name
      const inCatalog = !!chordName && chordName in shapes
      const baseStep: Step = {
        notes: ev.notes.map((p) => ({ ...p })),
        ...(ev.rest ? { rest: true } : {}),
        ...(ev.hold ? { hold: true } : {}),
        ...(ev.kept?.length ? { kept: ev.kept.map((p) => ({ ...p })) } : {}),
        ...(ev.technique ? { technique: ev.technique } : {}),
        ...(ev.stroke ? { stroke: ev.stroke } : {}),
        ...(ev.staccato ? { staccato: true } : {}),
        ...(ev.lyric ? { lyric: ev.lyric } : {}),
        ...(ev.fermata ? { fermata: true } : {}),
        ...(idx === 0 && measure.section ? { section: measure.section } : {}),
        writtenLength: ev.length,
        ...(chordName
          ? {
              ...(inCatalog ? { chord: chordName as ShapeName } : { chordLabel: chordName }),
              ...(ev.chord?.shape ? { chordShape: ev.chord.shape } : chordDiagram(chordName)),
              ...(ev.chord?.barre ? { chordBarre: { ...ev.chord.barre } } : {}),
            }
          : {}),
      }
      measureSteps.push(baseStep)
      for (let k = 1; k < span; k++) {
        measureSteps.push({
          notes: ev.notes.map((p) => ({ ...p })),
          hold: true,
          ...(ev.rest ? { rest: true } : {}),
        })
      }
    })
    return measureSteps
  })

  // 整首按最密的一对小节统一决定默认一行 1 小节或 2 小节，避免翻页/切层后忽宽忽窄。
  const twoBarsPerRow =
    song.twoBarsPerRow ??
    song.layers.every((l) => {
      for (let i = 0; i < l.measures.length; i += 2) {
        const pair = (l.measures[i]?.events.length ?? 0) + (l.measures[i + 1]?.events.length ?? 0)
        if (pair > 18) return false
      }
      return true
    })

  return {
    id: song.id + '-' + (song.layers[layerIndex] ? layerIndex : 0),
    title: song.meta.title,
    intro: song.meta.description,
    guide: [],
    tip: song.meta.source,
    target: '熟悉每句的旋律和换把，再连接相邻小节。',
    tempo: song.playback.bpm,
    capo: song.playback.capo,
    division: scoreDivision,
    beatsPerBar: (layer.measures[0]?.beats === 2 ? 2 : layer.measures[0]?.beats === 3 ? 3 : 4) as 2 | 3 | 4,
    // 弱起只缩短首小节的实际时值，拍号仍按原谱保留。
    barBeats: layer.measures.map(
      (m) => (m.pickupBeats ?? (m.beats === 2 ? 2 : m.beats === 3 ? 3 : 4)) as 1 | 2 | 3 | 4,
    ),
    barMeters: layer.measures.map((m) => (m.beats === 2 ? 2 : m.beats === 3 ? 3 : 4) as 2 | 3 | 4),
    steps,
    vocalLyrics: song.vocalLyrics,
    twoBarsPerRow,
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
