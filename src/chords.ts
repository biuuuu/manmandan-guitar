import { fingerOf, left, loc, pitch, shapes, type Position, type ShapeName } from './music.ts'

export const starters: ShapeName[] = [
  'Am',
  'C',
  'Em',
  'G',
  'D',
  'Dm',
  'E',
  'A',
  'Fmaj7',
  'Cmaj7',
  'Am7',
  'Em7',
]
export const quickChords: ShapeName[] = [...starters, 'F', 'Bm', 'G7', 'D7', 'A7', 'E7']
export const chordNames = Object.keys(shapes) as ShapeName[]
export const roots = [
  'C',
  'C# / Db',
  'D',
  'D# / Eb',
  'E',
  'F',
  'F# / Gb',
  'G',
  'G# / Ab',
  'A',
  'A# / Bb',
  'B',
]
export const families = {
  '': { label: '大三和弦', intervals: [0, 4, 7], degrees: '135' },
  m: { label: '小三和弦', intervals: [0, 3, 7], degrees: '135' },
  '7': { label: '属七和弦', intervals: [0, 4, 7, 10], degrees: '1357' },
  maj7: { label: '大七和弦', intervals: [0, 4, 7, 11], degrees: '1357' },
  m7: { label: '小七和弦', intervals: [0, 3, 7, 10], degrees: '1357' },
  sus2: { label: '挂二和弦', intervals: [0, 2, 7], degrees: '125' },
  sus4: { label: '挂四和弦', intervals: [0, 5, 7], degrees: '145' },
  add9: { label: '加九和弦', intervals: [0, 4, 7, 14], degrees: '1359' },
}
const letters = 'CDEFGAB'
const natural = [0, 2, 4, 5, 7, 9, 11]
export const qualityKeys = ['', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'add9'] as const
export const nameStyle = (name: string) => name.replace('#', '♯').replace(/^([A-G])b/, '$1♭')
export function fingerGroups(notes: Position[]) {
  // 横按覆盖的中间弦常由其他手指按在更高品。按指号分组，保留横按的两个端点。
  return [1, 2, 3, 4].flatMap((finger) => {
    // 单音课只记录弦和品，与手形高亮共用缺省指法，避免把按弦提示显示成空弦。
    const group = notes.filter((p) => p.fret && fingerOf(p) === finger).sort((a, b) => b.string - a.string)
    if (!group.length) return []
    const start = group[0].string,
      end = group.at(-1)!.string,
      fret = group[0].fret
    const barre = start !== end
    const where = barre ? '横按 ' + start + '–' + end + ' 弦 ' + fret + ' 品' : loc(group[0])
    return [{ finger, start, end, fret, barre, where, label: left[finger] + (barre ? '' : '按 ') + where }]
  })
}
function describe(name: ShapeName) {
  const [, root, kind] = /^([A-G][#b]?)(.*)$/.exec(name)!
  const type = kind as keyof typeof families
  const { label, intervals, degrees } = families[type]
  const rootId = roots.findIndex((r) => r.split(' / ').includes(root))
  const spellings = roots[rootId].split(' / ').map((r) => r + kind)
  // 按和弦的音程度数选择字母，避免把降 B 和弦里的降 B 写作升 A。
  const tones = intervals.map((distance, n) => {
    const pc = (rootId + distance) % 12
    const step = (letters.indexOf(root[0]) + Number(degrees[n]) - 1) % 7
    const alter = (pc - natural[step] + 12) % 12
    return { pc, text: letters[step] + (alter === 1 ? '♯' : alter === 11 ? '♭' : '') }
  })
  const notes = shapes[name]
  // 从和弦名取根音，再按音高类别找出所有八度。起拨弦取决于按法，不能用它来推断根音。
  const rootNotes = notes
    .filter((n) => pitch(n).midi % 12 === rootId)
    .sort((a, b) => pitch(a).midi - pitch(b).midi)
  const fingers = fingerGroups(notes)
  const omitted = tones.filter((t) => !notes.some((p) => pitch(p).midi % 12 === t.pc))
  const barre = fingers.some((f) => f.barre)
  return {
    name,
    rootId,
    rootName: nameStyle(root),
    rootNotes,
    // 这两种入门练习都从最粗的可拨弦开始。起拨位置只有一个，根音位置可以有多个。
    startNote: notes[0],
    spellings,
    type,
    label,
    tones,
    notes,
    fingers,
    barre,
    omitted,
    beginner: starters.includes(name),
  }
}
export const catalog = Object.fromEntries(chordNames.map((n) => [n, describe(n)])) as Record<
  ShapeName,
  ReturnType<typeof describe>
>
export function stringName(name: ShapeName, note: Position) {
  const t = pitch(note)
  return catalog[name].tones.find((n) => n.pc === t.midi % 12)?.text ?? t.name
}
export function normalizeChord(input: string) {
  // 大写 M7 是 maj7 的常见简写，小写 m7 仍表示小七和弦。
  return input
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, '')
    .replaceAll('♭', 'b')
    .replaceAll('♯', '#')
    .replace(/M7$/, 'maj7')
    .toLowerCase()
}
export function searchChords(input: string, pool: ShapeName[] = chordNames) {
  const q = normalizeChord(input)
  if (!q) return pool
  const exact: ShapeName[] = [],
    other: ShapeName[] = []
  for (const name of pool) {
    const { label, spellings } = catalog[name]
    const aliases = spellings.map(normalizeChord)
    if (aliases.includes(q)) exact.push(name)
    else if (aliases.some((n) => n.startsWith(q)) || label.includes(q)) other.push(name)
  }
  return [...exact, ...other]
}
