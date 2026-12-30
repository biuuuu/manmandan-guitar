import { catalog } from './chords.ts'
import { equal, type Position, type Step } from './music.ts'

export type ChordGrip = {
  name: string
  positions: Position[]
  notes: Position[]
  kept: Position[]
  byFret: boolean
  hold: boolean
}

function readShape(step: Step) {
  const name = step.chordLabel ?? step.chord
  if (!name) return
  const standard = step.chord && catalog[step.chord]
  const pattern = step.chordShape?.toLowerCase()
  // 同一个和弦可以有不同把位。原谱的六位按法优先，完全吻合时才借用和弦库的指号。
  const custom: Position[] | undefined =
    pattern && /^[0-9x]{6}$/.test(pattern)
      ? [...pattern].flatMap((f, i) => (f === 'x' ? [] : [{ string: 6 - i, fret: Number(f) }]))
      : undefined
  if (
    standard &&
    (!custom ||
      (standard.notes.length === custom.length && standard.notes.every((p, i) => equal(p, custom[i]))))
  ) {
    return { name, positions: standard.notes, fingers: standard.fingers }
  }
  if (custom?.length) return { name, positions: custom, fingers: undefined }
}

function applyNotes(shape: NonNullable<ReturnType<typeof readShape>>, step: Step): ChordGrip {
  const { name, positions, fingers } = shape
  const withFinger = (p: Position): Position =>
    p.finger != null ? p : (positions.find((n) => equal(n, p)) ?? p)
  const notes = step.notes.map(withFinger)
  const written = (step.kept ?? [])
    .map(withFinger)
    .filter((p) => p.fret > 0 && !notes.some((n) => n.string === p.string && n.fret < p.fret))
  const sounding = [...notes, ...written]
  const pressed = positions.filter((p) => p.fret > 0)
  // 空弦、低品旋律会让同弦较高的按法失效。横按的中间弦也要检查。
  const available = pressed.filter((p) => {
    const group = fingers?.find((g) => g.finger === p.finger)
    if (!group) return false
    return !sounding.some(
      (n) =>
        (n.string >= group.end && n.string <= group.start && n.fret < p.fret) ||
        (n.finger === group.finger && !pressed.some((q) => q.finger === group.finger && equal(q, n))) ||
        (equal(n, p) && n.finger !== p.finger),
    )
  })
  const extra = notes.filter((n) => n.fret && !n.finger)
  // 例如 Fmaj7 的 2 弦从 1 品加到 3 品，可保留食指，另用空闲的小指。
  // 只建议同一把位内、单个额外旋律音的指法，不用“几品就是几指”猜高把位。
  if (fingers && extra.length === 1 && extra[0].fret <= 5 && !step.technique) {
    const n = extra[0]
    const occupied = [...available, ...sounding.filter((p) => p.finger)]
    const finger = [1, 2, 3, 4].find((f) =>
      occupied.every(
        (p) =>
          p.finger &&
          f !== p.finger &&
          Math.abs(n.fret - p.fret) <= 3 &&
          (f > p.finger ? n.fret >= p.fret : n.fret <= p.fret),
      ),
    )
    if (finger) notes[notes.indexOf(n)] = { ...n, finger }
  }
  const byFret = !fingers || [...notes, ...written].some((n) => n.fret && !n.finger)
  const kept = [...written]
  // 当前拨到的和弦音仍可按住。保留这层信息，橙色高亮移动时留指名单不会逐音闪动。
  const anchors = !byFret ? available : notes.every((n) => positions.some((p) => equal(n, p))) ? pressed : []
  for (const p of anchors) {
    if (!kept.some((n) => equal(n, p))) kept.push(p)
  }
  return { name, positions, notes, kept, byFret, hold: !!step.hold }
}

// 和弦标记通常只出现在换和弦的第一格。索引整份谱，不依赖翻页、播放方向或上一次点击。
// 同一个音拆出的计时格共用一次计算，绝不把参考手形写回播放器的发声音符。
export function songGrips(steps: Step[]) {
  let shape: ReturnType<typeof readShape>
  let grip: ChordGrip | undefined
  return steps.map((step) => {
    if (step.chord || step.chordLabel) shape = readShape(step)
    if (!shape || step.rest) grip = undefined
    else if (!grip || !step.hold || step.writtenLength || step.chord || step.chordLabel || step.kept)
      grip = applyNotes(shape, step)
    return grip
  })
}
