// unknownFret 表示原谱只给出拨弦位置；fret 的 0 只是结构占位，绝不是空弦指示。
export type Position = {
  string: number
  fret: number
  finger?: number
  unknownFret?: true
  harmonic?: 'natural'
}
export type ShapeName = keyof typeof shapes
export type Technique = 'arp' | 'strum' | 'slide' | 'hammer' | 'pull' | 'roll'
export type WrittenLength = '1' | '2' | '4' | '8' | '16' | '32' | 'd2' | 'd4' | 'd8' | 't8' | 't4'
export type Step = {
  notes: Position[]
  chord?: ShapeName
  chordLabel?: string
  chordShape?: string
  chordBarre?: { fret: number; from: number; to: number }
  writtenLength?: WrittenLength
  hold?: boolean
  rest?: boolean
  lyric?: string
  kept?: Position[]
  startNote?: Position
  stroke?: 'down' | 'up'
  staccato?: boolean
  technique?: Technique
  section?: string
  fermata?: boolean
}
export type VocalLyric = { bar: number; at: number; text: string }
export type Lesson = {
  id: string
  title: string
  intro: string
  guide: string[]
  target: string
  steps: Step[]
  division: 1 | 2 | 4 | 24
  beatsPerBar?: 2 | 3 | 4
  barBeats?: (1 | 2 | 3 | 4)[]
  barMeters?: (2 | 3 | 4)[]
  tempo: number
  tip: string
  capo?: number
  vocalLyrics?: VocalLyric[]
  twoBarsPerRow?: boolean
}
export const strings = [1, 2, 3, 4, 5, 6]
export const frets = [0, 1, 2, 3, 4, 5]
export const fretRange = (maxFret = 5) => Array.from({ length: maxFret + 1 }, (_, i) => i)
export const right = ['', '无名指', '中指', '食指', '拇指', '拇指', '拇指']
export const rightCode = ['', 'a', 'm', 'i', 'p', 'p', 'p']
export function pluckingFingers(notes: Position[]) {
  // 两根低音弦同时响时，让食指接管较细的一根。按弦号判断，不依赖谱里两个音的排列顺序。
  const bassPair = notes.length === 2 && notes.every((p) => p.string >= 4)
  return notes.map(({ string }) =>
    bassPair && string === Math.min(notes[0].string, notes[1].string)
      ? { string, name: '食指', code: 'i' }
      : { string, name: right[string], code: rightCode[string] },
  )
}
export const left = ['放松', '食指', '中指', '无名指', '小指']
export const fingerOf = ({ fret, finger }: Position) => finger ?? Math.min(fret, 4)
export const equal = (a: Position, b: Position) =>
  !a.unknownFret && !b.unknownFret && a.string === b.string && a.fret === b.fret
export const loc = (p: Position) =>
  p.string +
  ' 弦 ' +
  (p.unknownFret ? '品位未标' : p.harmonic ? p.fret + ' 品自然泛音' : p.fret === 0 ? '空弦' : p.fret + ' 品')
const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const numbers = ['1', '♯1', '2', '♯2', '3', '4', '♯4', '5', '♯5', '6', '♯6', '7']
const naturalSyllables = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']
// 同一音高有多种写法，保留和弦中的升降号。例如 B♭ 写作 ♭Si，A♯ 写作 ♯La。
export function sungName(name: string) {
  return name.slice(1) + naturalSyllables['CDEFGAB'.indexOf(name[0])]
}
const solfege = names.map(sungName)

// 标准调弦，按从最细的 1 弦到最粗的 6 弦排列。C 大调简谱以 C4 为 1。
export function pitch({ string, fret }: Position, capo = 0) {
  const midi = [0, 64, 59, 55, 50, 45, 40][string] + fret + capo
  return nameOf(midi)
}
export function nameOf(midi: number) {
  const index = midi % 12
  const octave = Math.floor(midi / 12) - 1
  return {
    midi,
    name: names[index],
    full: names[index] + octave,
    syllable: solfege[index],
    number: numbers[index],
    octave,
    frequency: 440 * 2 ** ((midi - 69) / 12),
  }
}

// 形状由粗弦到细弦记录，x 为不拨的弦。品号与左手指号必须单独保存。
function shape(pattern: string, fingers: string) {
  return [...pattern].flatMap((f, i) =>
    f === 'x' ? [] : [{ string: 6 - i, fret: Number(f), finger: Number(fingers[i]) }],
  )
}
// 重复指号表示同一根手指横按，实际覆盖范围由两端的弦号确定。
export const shapes = {
  Am: shape('x02210', 'x02310'),
  C: shape('x32010', 'x32010'),
  Em: shape('022000', '023000'),
  G: shape('320003', '210003'),
  D: shape('xx0232', 'xx0132'),
  Dm: shape('xx0231', 'xx0231'),
  E: shape('022100', '023100'),
  A: shape('x02220', 'x01230'),
  Fmaj7: shape('xx3210', 'xx3210'),
  Cmaj7: shape('x32000', 'x32000'),
  Am7: shape('x02010', 'x02010'),
  Em7: shape('020000', '020000'),
  // 三和弦覆盖十二个根音。所有按法落在当前互动指板的前五品内。
  F: shape('133211', '134211'),
  Bm: shape('x24432', 'x13421'),
  B: shape('x24442', 'x12341'),
  Cm: shape('x35543', 'x13421'),
  Fm: shape('133111', '134111'),
  Gm: shape('355333', '134111'),
  'F#': shape('244322', '134211'),
  'F#m': shape('244222', '134111'),
  Ab: shape('431114', '321114'),
  'G#m': shape('421104', '321104'),
  Bb: shape('x13331', 'x12341'),
  Bbm: shape('x13321', 'x13421'),
  Db: shape('x43121', 'x43121'),
  'C#m': shape('x42120', 'x42130'),
  Eb: shape('xx1343', 'xx1243'),
  Ebm: shape('xx1342', 'xx1342'),
  // 七和弦、挂留和弦和加九和弦。
  A7: shape('x02020', 'x02030'),
  B7: shape('x21202', 'x21304'),
  C7: shape('x32310', 'x32410'),
  D7: shape('xx0212', 'xx0213'),
  E7: shape('020100', '020100'),
  F7: shape('131211', '131211'),
  G7: shape('320001', '320001'),
  Amaj7: shape('x02120', 'x02130'),
  Bmaj7: shape('x24342', 'x13241'),
  Dmaj7: shape('xx0222', 'xx0123'),
  Emaj7: shape('021100', '032100'),
  Gmaj7: shape('320002', '310002'),
  Bm7: shape('x24232', 'x13121'),
  Cm7: shape('x35343', 'x13121'),
  Dm7: shape('xx0211', 'xx0211'),
  Fm7: shape('131111', '131111'),
  'F#m7': shape('242222', '131111'),
  Gm7: shape('353333', '131111'),
  Asus2: shape('x02200', 'x02300'),
  Asus4: shape('x02230', 'x01240'),
  Dsus2: shape('xx0230', 'xx0130'),
  Dsus4: shape('xx0233', 'xx0134'),
  Esus4: shape('022200', '012300'),
  Gsus4: shape('330013', '230014'),
  Cadd9: shape('x32033', 'x21034'),
  Gadd9: shape('320203', '310204'),
}
export function arpeggio(chord: ShapeName, order: string): Step[] {
  // 以这一组弦序的第一个音为准，动画走到高音时，起拨提示仍留在原位。
  const positions = [...order].map((s) => shapes[chord].find((p) => p.string === Number(s))!)
  return positions.map((p) => ({ chord, notes: [p], startNote: positions[0] }))
}

// 两位数依次表示弦号和品位，同行的多个位置用 + 连接，表示同时拨响。
export function tab(text: string): Step[] {
  return text
    .split(' ')
    .map((cell) => ({ notes: cell.split('+').map((v) => ({ string: +v[0], fret: +v[1] })) }))
}
// 第 3 课与独立唱名练习沿用同一套第一把位，两个 Do 分别是 C3 和 C4。
export const cScale = tab('53 40 42 43 30 32 20 21').map((step) => step.notes[0])
export const groups = [
  { name: '识谱与旋律', start: 0, end: 3 },
  { name: '节奏与和弦', start: 3, end: 5 },
  { name: '简单指弹', start: 5, end: 7 },
  { name: '弹唱选修', start: 7, end: 8 },
]
export const lessons: Lesson[] = [
  {
    id: 'first',
    title: '读谱与左手按弦',
    intro: '从 2 弦 1 品开始，跟着六线谱弹出 8 个音。',
    tempo: 60,
    division: 1,
    steps: tab('21 23 10 13 10 23 20 21'),
    guide: [
      '最细的是 1 弦，对应谱子最上面的线。旁边是 2 弦。先只看橙色圆点，细白圈是这节课还会用到的其他音。',
      '找到 2 弦上的数字 1。左手食指立起来，在第一根金属品丝靠琴头的一侧按住，右手中指拨 2 弦。不要直接压在金属丝上。',
      '下一音换成 2 弦 3 品，用无名指按。看到 0 就松开那根弦。先点谱上的数字逐个听，再按播放键一起弹。',
    ],
    target: '看着谱连弹两小节，空弦和按弦的声音都清楚。',
    tip: '如果有杂音，先把指尖移近品丝，再试着少用一点力。',
  },
  {
    id: 'melody',
    title: '跨弦弹一段旋律',
    intro: '只用最细的两根弦，听听旋律怎样从高音落回低音。',
    tempo: 58,
    division: 1,
    steps: tab('10 13 10 21 23 20 23 21'),
    guide: [
      '先把最细的 1 弦和 2 弦分别拨响。右手无名指管 1 弦，中指管 2 弦。',
      '前三个音都在 1 弦，先拨空弦，再按 3 品，再松开。第四个音才换到 2 弦。',
      '先哼一下后四个音，再回到吉他上弹。碰到换弦会停顿，单独点第 3、4 个音来回练。',
    ],
    target: '不看右手也能换到正确的弦，连续弹完 8 拍。',
    tip: '让右手手指停在各自负责的琴弦附近，拨完不用抬得很高。',
  },
  {
    id: 'scale',
    title: '找到 Do Re Mi',
    intro: '弹一遍 C 大调音阶，把指板上的位置和唱名连起来。',
    tempo: 60,
    division: 1,
    steps: cScale.map((p) => ({ notes: [p] })),
    guide: [
      '从 5 弦 3 品的 C3 起步，依次唱 Do、Re、Mi、Fa、Sol、La、Si、Do。最后是高一个八度的 C4。',
      '把指板切到「唱名」，跟着 Do、Re、Mi 唱。切回「音名」对照 C、D、E，切到「简谱」对照 1、2、3。数字下方的小点表示低八度。',
      '同一根弦上，相邻两品差半音。Mi 到 Fa、Si 到 Do 只差一品，听听这两对音靠得有多近。',
    ],
    target: '边弹边唱出八个音，能在两个位置找到 Do。',
    tip: '六线谱上的数字永远是品位。把指板切到简谱时，圆点里才是音级。',
  },
  {
    id: 'rhythm',
    title: '重温 53231343',
    intro: '用你熟悉的右手顺序练节拍。先弹空弦，每拍均匀拨两下。',
    tempo: 52,
    division: 2,
    steps: tab('50 30 20 30 10 30 40 30'),
    guide: [
      '这里的 53231343 说的是拨弦顺序。左手先休息，所以六线谱上全是 0。数字在哪条线上就拨哪根弦。',
      '右手拇指弹 5、4 弦，食指弹 3 弦，中指弹 2 弦，无名指弹 1 弦。',
      '打开「随谱打拍」，数「1 和 2 和 3 和 4 和」。每拍弹两个音，后一个弹在两声的正中间。独立节拍器的「练 53231343」会把中间的「和」也轻轻打出来。',
    ],
    target: '开循环跟弹三轮，拇指从 5 弦换到 4 弦时也不抢拍。',
    tip: '如果两下挤在一起，先把速度降到 40 BPM，大声数出每个「和」。',
  },
  {
    id: 'chord',
    title: 'Am 与 C 和弦转换',
    intro: '保持食指和中指不动，只移动无名指，给 53231343 换个颜色。',
    tempo: 45,
    division: 2,
    steps: [...arpeggio('Am', '53231343'), ...arpeggio('C', '53231343')],
    guide: [
      '先摆好 Am。食指按 2 弦 1 品，中指按 4 弦 2 品，无名指按 3 弦 2 品。保持整个手形，右手从 5 弦开始。',
      '换 C 时食指和中指留在原地，无名指从 3 弦 2 品移到 5 弦 3 品，放开 3 弦。两个和弦都不拨 6 弦。',
      '金色「起拨」标记第一下拨哪根弦，蓝圈标出根音，橙色跟着当前音移动。保持手形，右手弹稳节奏。',
    ],
    target: '慢速从 Am 换到 C，两次都能清楚弹响 2 弦。',
    tip: '点击第二小节的第一个音，比较两个和弦的手形。',
  },
  {
    id: 'bass',
    title: '给旋律加上低音',
    intro: '回到第 2 课的旋律，在每小节第一拍加一根低音弦。',
    tempo: 52,
    division: 1,
    steps: tab('10+50 13 10 21 23+60 20 23 21'),
    guide: [
      '先把第 2 课的旋律单独弹一遍。再让右手拇指提前轻靠在 5 弦上。',
      '第一拍 1 弦和 5 弦都是空弦。无名指和拇指同时拨，不用扫过中间的琴弦。',
      '第二小节第一拍，左手无名指按 2 弦 3 品，右手中指和拇指同时拨 2 弦、6 弦。低音轻一些，让高音唱出来。',
    ],
    target: '两处双音都能一起响，低音不会盖住上面的旋律。',
    tip: '上下对齐的数字要同时拨。先点这两列听一听，再试着合弹。',
  },
  {
    id: 'fingerstyle',
    title: '第一段指弹小练习',
    intro: '把旋律、低音和中间的空弦合起来，完成两小节指弹。',
    tempo: 44,
    division: 2,
    steps: tab('10+50 30 13 30 10 30 21 30 23+60 30 20 30 23 30 21 30').map((step, i, all) =>
      i % 2 ? { ...step, kept: all[i - 1].notes.filter((p) => p.fret) } : step,
    ),
    guide: [
      '每一拍的前半拍都沿用上一课的动作。先单独弹出带低音的旋律。',
      '在每个「和」上，让右手食指轻拨 3 弦空弦。左手按 2 弦时指尖竖起来，让 3 弦自由振动。',
      '开循环，跟着「1 和 2 和」轻声数拍。让旋律最响，穿插的 3 弦最轻。最后的余音可以多留一会儿。',
    ],
    target: '不间断地弹完两小节，自己能清楚哼出高音旋律。',
    tip: '如果手忙脚乱，就退回第 6 课。两课的区别只有中间多了 3 弦空弦。',
  },
  {
    id: 'sing',
    title: '试试边弹边唱',
    intro: '左手摆好 Am 和 C，右手每拍拨一下，先轻轻哼一个长音。',
    tempo: 56,
    division: 1,
    steps: [...arpeggio('Am', '5321'), ...arpeggio('C', '5321')],
    guide: [
      '这次回到第 5 课的两个和弦，右手减到每拍一个音。等手稳了，再加人声。',
      '先跟着伴奏说出「一、二、三、四」。如果换和弦卡住，就先只在第一拍拨第 5 弦，其余三拍继续数。',
      '两种和弦都有 1 弦空弦的 Mi。先听它的音高，试着用舒服的音区哼唱 Mi，每小节唱四拍。',
    ],
    target: '跟着伴奏哼完两小节，手上的拍子保持均匀。',
    tip: '想继续练指弹，随时可以回到第 7 课。',
  },
]
export const duration = (bpm: number, division: number) => 60 / bpm / division
export const clampBpm = (v: number) => Math.max(30, Math.min(140, Math.round(v)))
