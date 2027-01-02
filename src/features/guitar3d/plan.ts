import { articulation, legatoLinks } from '../../lib/articulation.ts'
import { equal, pluckingFingers, shapes, type Position, type Step } from '../../lib/music.ts'
import { songGrips } from '../../lib/fretting.ts'

export type StudyStep = Step & { action?: 'bend' | 'vibrato' | 'mute' | 'palm' | 'tap' | 'tremolo' }
export type Contact = Position & {
  offset: number
  finger: number
  active: boolean
  to: number
  suggested: boolean
}
export type Pose = {
  start: number
  end: number
  step: StudyStep
  chord?: string
  fingers: Contact[]
  plucks: { string: number; code: string }[]
  gap: number
  link?: 'hammer' | 'pull' | 'slide'
  slideFrom?: Contact[]
  linkedStrings: number[]
  partial: boolean
  home: number
}
export type Overrides = Record<string, number>
export const keyFor = (i: number, p: Position) => [i, p.string, p.fret].join('-')
const stopped = (p: Position) => !p.unknownFret && p.fret > 0
const same = (a: Position, b: Position) => equal(a, b) && a.harmonic === b.harmonic
export const fretX = (n: number) => 648 * (2 ** (-n / 12) - 1)
export const pressX = (p: Position, capo: number) =>
  fretX(capo + p.fret) +
  (p.harmonic ? 0 : Math.min(6, (fretX(capo + p.fret - 1) - fretX(capo + p.fret)) * 0.29))
export const stringY = (s: number, x: number) => (s - 3.5) * (7.2 - x * 0.0061)

export function fingering(steps: StudyStep[], overrides: Overrides = {}, exact = false) {
  const grips = songGrips(steps)
  let barre: Step['chordBarre']
  const poses: Pose[] = []
  const byTick: Pose[] = []
  // 延音格共享同一个姿态，只有明确的空挥需要单独的右手动作。
  for (let i = 0; i < steps.length;) {
    const step = steps[i]
    let end = i + 1
    while (
      end < steps.length &&
      steps[end].hold &&
      !steps[end].stroke &&
      !steps[end].chord &&
      !steps[end].kept
    )
      end++
    if (step.chord || step.chordLabel || step.chordBarre) barre = step.chordBarre
    const grip = grips[i]
    const notes = step.rest ? [] : (grip?.notes ?? step.notes)
    const prev = poses.at(-1)
    // 与发声和谱面共用连奏判断。双音滑行的两根弦都要延续原指，其余弦照常拨。
    const links = legatoLinks(prev?.step, step)
    const link = links[0]?.kind
    const linkedStrings = links.map((l) => l.string)
    const targets: Position[] = notes.filter(stopped)
    const hold = (p: Position) => {
      if (
        stopped(p) &&
        !targets.some((q) => same(q, p)) &&
        !notes.some((q) => q.string === p.string && (q.fret < p.fret || q.harmonic || q.unknownFret))
      )
        targets.push(p)
    }
    if (!step.rest) {
      for (const p of grip?.kept ?? step.kept ?? []) hold(p)
      // 非标准和弦图也可单独给出横按范围，只有不存在被压住的低品旋律音时才保留。
      if (barre) {
        const { fret, from, to } = barre
        if (!notes.some((p) => p.string <= from && p.string >= to && p.fret < fret)) {
          for (const string of [from, to]) hold({ string, fret, finger: 1 })
        }
      }
      if (link === 'hammer') {
        for (const { string, fromFret } of links) {
          const prior = prev?.fingers.find((f) => f.string === string && f.fret === fromFret)
          if (prior) hold(prior)
        }
      }
      // 勾弦的目标音要提前按好，否则释放高音时会误响空弦。
      if (step.technique === 'pull') {
        for (const { string, fromFret, toFret } of legatoLinks(step, steps[end])) {
          const lower = steps[end].notes.find((p) => p.string === string && p.fret === toFret)
          if (lower && toFret < fromFret) hold(lower)
        }
      }
    }
    const first = Math.min(...targets.map((p) => p.fret))
    const home = targets.length ? Math.max(1, first <= 4 ? 1 : first - 1) : (prev?.home ?? 1)
    let partial = notes.some((p) => p.unknownFret)
    const fingers: Contact[] = []
    const requests = targets
      .map((p, order) => {
        const override = overrides[keyFor(i, p)]
        const active = notes.some((q) => same(q, p))
        const barred = barre && p.fret === barre.fret && p.string <= barre.from && p.string >= barre.to
        const sliding =
          link === 'slide' && linkedStrings.includes(p.string) && active
            ? prev?.fingers.find((f) => f.active && f.string === p.string)?.finger
            : undefined
        return {
          p,
          active,
          order,
          override,
          preferred: override || sliding || p.finger || (barred ? 1 : undefined),
        }
      })
      .sort(
        (a, b) =>
          Number(!!b.override) - Number(!!a.override) ||
          Number(b.active) - Number(a.active) ||
          Number(!!b.preferred) - Number(!!a.preferred) ||
          a.order - b.order,
      )
    // 优先尊重手动指号和已知和弦手形。未指定时比较相邻把位与上一拍，禁止一指同时按两个品。
    for (const { p, active, override, preferred } of requests) {
      const prior = prev?.fingers.find((q) => same(p, q))
      const score = (finger: number) => {
        let cost = Math.abs(finger - (p.fret - home + 1)) * 2
        if (prior?.finger === finger) cost -= 6
        if (preferred === finger) cost -= 50
        const last = prev?.fingers.find((q) => q.finger === finger)
        if (last) cost += Math.min(4, Math.abs(last.fret - p.fret))
        for (const q of fingers) {
          if (q.finger === finger) {
            // 仅合并同品并且中间没有空弦、低品音的横按。
            const across = preferred === finger || (finger === 1 && p.fret === first && targets.length > 4)
            if (
              !across ||
              q.fret !== p.fret ||
              p.harmonic ||
              q.harmonic ||
              notes.some(
                (n) =>
                  n.string >= Math.min(q.to, p.string) &&
                  n.string <= Math.max(q.string, p.string) &&
                  n.fret < p.fret,
              )
            )
              return Infinity
            cost -= 2
          } else {
            if ((p.fret - q.fret) * (finger - q.finger) < 0) cost += 17
            if (p.fret === q.fret && (p.string - q.string) * (finger - q.finger) > 0) cost += 2
            if (p.string === q.string && q.fret < p.fret && finger < q.finger) cost += 20
          }
        }
        return cost
      }
      const pick = [1, 2, 3, 4]
        .map((finger) => ({ finger, cost: score(finger) }))
        .sort((a, b) => a.cost - b.cost)[0]
      if (!Number.isFinite(pick.cost) || (!active && preferred && preferred !== pick.finger)) {
        partial = true
        continue
      }
      const old = fingers.find((q) => q.finger === pick.finger)
      const suggested = !override && (!p.finger || p.finger !== pick.finger)
      if (old) {
        old.string = Math.max(old.string, p.string)
        old.to = Math.min(old.to, p.string)
        old.active ||= active
        old.suggested ||= suggested
      } else fingers.push({ ...p, offset: 0, finger: pick.finger, active, to: p.string, suggested })
    }
    const { notes: ordered, gap } = articulation({ ...step, notes }, exact)
    const picked = step.hold ? [] : ordered.filter((q) => !linkedStrings.includes(q.string))
    const plucks = pluckingFingers(picked)
    // 同时拨三个以上的音，拇指负责最低音，其余手指按弦序分配。
    if (picked.length >= 3 && !step.stroke && picked.length <= 4) {
      plucks
        .sort((a, b) => b.string - a.string)
        .forEach((p, j) => (p.code = j === 0 && p.string >= 4 ? 'p' : 'pima'[j + 4 - picked.length]))
    }
    const pose: Pose = {
      start: i,
      end,
      step,
      gap,
      chord: grip?.name ?? step.chordLabel ?? step.chord,
      fingers,
      plucks,
      partial,
      home,
      link,
      // 保留上一拍的实际指位。指腹错位量在全曲排指完成后才确定，落点和光轨需要共用它。
      slideFrom: link === 'slide' ? prev?.fingers : undefined,
      linkedStrings,
    }
    poses.push(pose)
    while (i < end) byTick[i++] = pose
  }
  // 同品相邻两弦比指尖窄，靠琴枕的手指后撤。提前看完整段留指，避免新手指落下时把原手指推走。
  for (let finger = 1; finger <= 4; finger++) {
    let run: Contact[] = []
    let offset = 0
    const finish = () => {
      for (const p of run) p.offset = offset
      run = []
      offset = 0
    }
    for (const pose of poses) {
      const p = pose.fingers.find((f) => f.finger === finger)
      if (run.length && (!p || !same(run[0], p) || run[0].to !== p.to)) finish()
      if (!p || p.harmonic || p.to !== p.string) continue
      run.push(p)
      // A、B 等和弦有三指挤在同一品。按连续的弦组统一错开，避免中间一指抵消两侧的偏移。
      const row = pose.fingers.filter((q) => q.fret === p.fret && q.to === q.string)
      let low = p.string,
        high = p.string
      while (row.some((q) => q.string === low - 1)) low--
      while (row.some((q) => q.string === high + 1)) high++
      const ahead = row.filter((q) => q.string >= low && q.string <= high && q.finger > finger).length
      // 两指同品即使隔一根弦，弯曲的末节也可能相撞。错开指腹，给指节留出空间。
      const pair = row.length === 2 && Math.abs(row[0].string - row[1].string) <= 2
      const spread = pair ? (row.some((q) => q.finger > finger) ? 10 : -3) : low === high ? 0 : 10 * ahead - 3
      if (Math.abs(spread) > Math.abs(offset)) offset = spread
    }
    finish()
  }
  return { byTick, poses }
}

// 独立的动作练习仅供观察关节、触弦和离弦顺序，不向曲谱写入示范数据。
const single = (string: number, fret: number, finger?: number, extra?: Partial<StudyStep>): StudyStep => ({
  notes: [{ string, fret, finger }],
  ...extra,
})
const chord = (name: keyof typeof shapes, stroke: 'down' | 'up' = 'down'): StudyStep => ({
  chord: name,
  notes: shapes[name],
  stroke,
})
export const studies: Record<string, { steps: StudyStep[]; guide: string; right?: boolean }> = {
  按弦与留指: {
    steps: [
      single(2, 1, 1, { chord: 'Fmaj7' }),
      single(2, 3, 4, { chord: 'Fmaj7' }),
      single(2, 1, 1, { chord: 'Fmaj7' }),
    ],
    guide: '食指保持在 2 弦 1 品，小指按下再抬起。',
  },
  和弦转换: { steps: [chord('C'), chord('Am'), chord('C')], guide: '食指和中指留在原位，只移动无名指。' },
  大横按: { steps: [chord('F'), chord('G'), chord('F')], guide: '食指侧面压住六根弦，拇指在琴颈背面支撑。' },
  小横按: {
    steps: [
      {
        notes: [
          { string: 1, fret: 1, finger: 1 },
          { string: 2, fret: 1, finger: 1 },
        ],
      },
      single(1, 3, 3, {
        kept: [
          { string: 2, fret: 1, finger: 1 },
          { string: 1, fret: 1, finger: 1 },
        ],
      }),
    ],
    guide: '食指第一关节同时压住两根细弦。',
  },
  击弦与勾弦: {
    steps: [
      single(2, 1, 1, { technique: 'hammer' }),
      single(2, 3, 3, { technique: 'pull' }),
      single(2, 1, 1),
    ],
    guide: '右手只拨第一下，食指按住，无名指击下后向掌心勾离。',
  },
  滑音: {
    steps: [
      single(3, 3, 2, { technique: 'slide' }),
      single(3, 6, 2, { technique: 'slide' }),
      single(3, 3, 2),
    ],
    guide: '保持指尖与琴弦接触，手腕带动手指滑动。',
  },
  双弦滑音: {
    steps: [4, 8, 4].map((fret, i) => ({
      notes: [
        { string: 4, fret, finger: 2 },
        { string: 3, fret, finger: 3 },
      ],
      technique: i < 2 ? 'slide' : undefined,
    })),
    guide: '同时拨响 4 弦和 3 弦，两指一起从 4 品滑到 8 品，再滑回来。',
  },
  换把: {
    steps: [single(2, 2, 1), single(2, 4, 3), single(2, 7, 1), single(2, 9, 3)],
    guide: '先卸力再移动手腕，到位后重新按实。',
  },
  揉弦: {
    steps: [single(2, 5, 3, { action: 'vibrato' }), single(2, 5, 3)],
    guide: '按住音后小幅往复摆动手腕。',
  },
  推弦: {
    steps: [single(2, 5, 3, { action: 'bend' }), single(2, 5, 3)],
    guide: '向粗弦方向推弦，再平稳放回。',
  },
  自然泛音: {
    steps: [{ notes: [{ string: 1, fret: 12, finger: 3, harmonic: 'natural' }] }, single(1, 0)],
    guide: '在 12 品品丝正上方轻触，拨响后松开。',
  },
  左手闷音: { steps: [chord('Am'), { ...chord('Am'), action: 'mute' }], guide: '放松压力，手指仍接触琴弦。' },
  分解和弦: {
    steps: [5, 3, 2, 3, 1, 3, 4, 3].map((s) => ({
      chord: 'C',
      notes: shapes.C.filter((p) => p.string === s),
    })),
    right: true,
    guide: '拇指负责低音，食指、中指、无名指分别拨 3、2、1 弦。',
  },
  同时拨弦: {
    steps: [
      {
        notes: [
          { string: 5, fret: 0 },
          { string: 2, fret: 0 },
        ],
      },
      {
        notes: [
          { string: 4, fret: 0 },
          { string: 1, fret: 0 },
        ],
      },
    ],
    right: true,
    guide: '拇指和高音手指同时离弦。',
  },
  上下扫弦: {
    steps: [chord('Em'), chord('Em', 'up')],
    right: true,
    guide: '手腕放松，向下扫过粗弦到细弦，向上带回。',
  },
  琶音: {
    steps: [{ chord: 'C', notes: shapes.C, technique: 'arp' }],
    right: true,
    guide: '从低音弦到高音弦依次拨响。',
  },
  轮扫: {
    steps: [{ chord: 'Em', notes: shapes.Em, technique: 'roll' }],
    right: true,
    guide: '手指依次打开，顺势扫过琴弦。',
  },
  轮指: {
    steps: [single(1, 0, undefined, { action: 'tremolo' })],
    right: true,
    guide: '无名指、中指、食指依次拨同一根弦。',
  },
  拍弦: {
    steps: [{ notes: shapes.Em, chord: 'Em', action: 'tap' }, single(1, 0)],
    right: true,
    guide: '放松手腕，拇指侧面轻拍低音弦。',
  },
  掌根闷音: {
    steps: [single(6, 0, undefined, { action: 'palm' }), single(5, 0, undefined, { action: 'palm' })],
    right: true,
    guide: '掌根靠近琴桥轻触低音弦，拇指拨弦。',
  },
}
