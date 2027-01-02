import { v, curledFinger, fingerLengths, layAcross, restingPinky, type Joint, type Rig } from './hand.ts'
import { fretX, pressX, stringY, type Pose, type Contact } from './plan.ts'
import { neckHalfWidth, stringZ } from './instrument.ts'

export const limit = (t: number, min = 0, max = 1) => Math.min(max, Math.max(min, t))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(t: number) {
  const f = limit(t)
  return f * f * (3 - 2 * f)
}
export type Moment = {
  pose: Pose
  next?: Pose
  phase: number
  seconds: number
  duration: number
  playing: boolean
}
const fingerOffsets = [0, 27, 9, -10, -27]
function landingX(p: Contact, capo: number) {
  const width = fretX(capo + p.fret - 1) - fretX(capo + p.fret)
  return pressX(p, capo) + p.offset * Math.min(1, width / 26)
}
export function landing(p: Contact, capo: number, pose: Pose) {
  const x = landingX(p, capo)
  const pressure = pose.step.action === 'mute' ? 1.6 : 0
  return v(x, stringY(p.string, x), p.harmonic ? stringZ(x) + 6.1 : 7.8 + pressure)
}
const find = (pose: Pose, finger: number) => pose.fingers.find((f) => f.finger === finger)
export function handCenter(p: Pose, capo: number) {
  if (!p.fingers.length) return fretX(p.home + capo + 1.1)
  const centers = p.fingers.map((f) => pressX(f, capo) - fingerOffsets[f.finger])
  return (Math.min(...centers) + Math.max(...centers)) / 2
}
function bendOffset(m: Moment) {
  if (!m.playing) return 0
  switch (m.pose.step.action) {
    case 'bend':
      return 6 * Math.sin(Math.PI * m.phase) ** 2
    case 'vibrato':
      return 1.55 * Math.sin(m.phase * Math.PI * 8) * Math.sin(m.phase * Math.PI)
    default:
      return 0
  }
}
// 复用琴颈模型的三次贝塞尔截面。s=0 在颈背中央，-1 在靠近细弦的下缘。
// 从曲面沿外法线抬高一个指腹厚度，换到高品时拇指绕过琴颈下沿，避开琴跟。
function frettingThumb(origin: Joint) {
  const anchor = origin.x - 6
  const atHeel = smooth((-anchor - 307) / 49)
  const onBody = smooth((-anchor - 355) / 44)
  const x = lerp(limit(anchor + 19, -323, -14), anchor + 47, onBody)
  const width = neckHalfWidth(x)
  const s = lerp((origin.y + 52) * 0.01, -1, atHeel)
  const normal = v(0, 33 * s, -1.5 * width * (1 - s * s)).normalize()
  const pad = v(x, width * s * (1.5 - 0.5 * s * s), -23.5 + 16.5 * s * s + onBody * 7).addScaledVector(
    normal,
    7.4,
  )
  // 从指腹倒推末节、近节和掌骨，保持骨长，同时让掌骨根部收在掌心内。
  const [metacarpal, proximal, distal] = fingerLengths[0]
  const ip = pad.clone().add(v(7 - 14 * atHeel, -18, -5 + 12 * atHeel).setLength(distal))
  const knuckle = ip.clone().add(v(5 - 19 * atHeel, -24, 4 + 7 * atHeel).setLength(proximal))
  const base = knuckle.clone().add(v(-13 - 10 * atHeel, -26, 18 - 14 * atHeel).setLength(metacarpal))
  return [base, knuckle, ip, pad]
}

export function leftHand(m: Moment, capo: number) {
  const { pose: a, phase, seconds, duration } = m,
    b = m.next ?? a
  const from = handCenter(a, capo),
    to = handCenter(b, capo)
  // 换把的时间随距离增加，手腕先行。慢放时动作也按相同比例拉长。
  const travel = Math.abs(from - to)
  const window = limit((0.195 + travel * 0.0015) / duration, 0.27, 0.72)
  const t = m.playing ? limit(1 - (1 - phase) / window) : 0
  const shift = smooth(t * 1.18)
  const anchor = lerp(from, to, shift)
  const angle = -0.06 + limit((to - from) / 200, -0.1, 0.1) * Math.sin(Math.PI * t)
  const along = v(-angle, 1, 0).normalize(),
    lateral = v(1, angle, 0).normalize()
  const reach = (pose: Pose) => Math.max(1, ...pose.fingers.map((f) => f.string))
  const extension = lerp(reach(a), reach(b), shift)
  // 越过琴颈接合处后手腕向琴面外侧绕开琴肩，拇指沿颈背移向下缘。
  const heel = smooth((-anchor - 293) / 80)
  const origin = v(
    anchor + 6,
    -66 + extension * 3.4,
    8 + heel * 25 + Math.sin(t * Math.PI) * Math.min(3, travel * 0.16),
  )
  const digits: Joint[][] = []
  const stops: { x: number; y: number; finger: number; first: number; last: number; harmonic: boolean }[] = []
  digits.push(frettingThumb(origin))
  const bend = bendOffset(m)
  for (let finger = 1; finger <= 4; finger++) {
    const old = find(a, finger),
      next = find(b, finger)
    const barre = old && old.to !== old.string
    const stationary =
      old && next && old.string === next.string && old.fret === next.fret && old.to === next.to
    const linked =
      old && next && b.link === 'slide' && b.linkedStrings.includes(old.string) && old.string === next.string
    const hammer = next && b.link === 'hammer' && b.linkedStrings.includes(next.string) && next.active
    const pull = old && b.link === 'pull' && b.linkedStrings.includes(old.string) && old.active
    const idle = (x: number, pose: Pose) => {
      const side = fingerOffsets[finger]
      const hover = v(x + side * 1.44, [0, -8, -4, -6, -12][finger], [0, 17, 18, 20, 23][finger])
      // 未按弦的手指自然悬停，指尖避开正在工作的邻指。
      for (const q of pose.fingers) {
        const gap = hover.x - pressX(q, capo)
        if (Math.abs(gap) < 22 && Math.abs(stringY(q.string, hover.x) - hover.y) < 17)
          hover.x += (q.finger > finger ? 1 : -1) * (22 - Math.abs(gap)) * 0.79
      }
      return hover
    }
    const start = old ? landing(old, capo, a) : idle(from, a),
      end = next ? landing(next, capo, b) : idle(to, b)
    // 每个手指错开少许离弦。击弦在末段才迅速落指，滑音和留指全程贴弦。
    const travelT = linked
      ? smooth(t)
      : hammer
        ? smooth((t - 0.28) / 0.72)
        : smooth((t - 0.024 * (finger - 1)) / 0.92)
    const tip = start.clone().lerp(end, travelT)
    if (!stationary && !linked) {
      tip.z += Math.sin(Math.PI * travelT) * (hammer ? 9 : old && next ? 11 : 3)
      if (pull) tip.y -= 4 * Math.sin(travelT * Math.PI)
    }
    if (old?.active) {
      tip.y += bend
      if (old.harmonic && m.playing) tip.z += 14 * smooth((phase - 0.15) / 0.23) * (1 - smooth(t))
    }
    const root = origin.clone().addScaledVector(lateral, fingerOffsets[finger])
    root.y += [0, 4, 4, -2, -9][finger]
    root.z += [0, 0, 4, 3, -2][finger]
    root.x += limit((tip.x - root.x) * 0.24, -8, 8)
    const barWeight = lerp(barre ? 1 : 0, next && next.to !== next.string ? 1 : 0, travelT)
    root.x = lerp(root.x, tip.x, barWeight)
    const bones = curledFinger(root, tip, finger, 'left')
    if (barWeight > 0) {
      // 横按时逐渐放平指腹。小横按只伸直第一指节，大横按才伸展近端关节。
      const near = old && barre ? old : next!
      layAcross(bones, finger, near.string - near.to, barWeight)
    }
    digits.push(bones)
    if (old && (stationary || linked || travelT < 0.5))
      stops.push({ x: tip.x, y: tip.y, finger, first: old.string, last: old.to, harmonic: !!old.harmonic })
  }
  return { rig: { origin, along, lateral, digits }, stops, bend, anchor, seconds }
}

function pinky(origin: Joint, lateral: Joint, ring: Joint[]) {
  return restingPinky(origin.clone().addScaledVector(lateral, fingerOffsets[4]), lateral, ring)
}

const pickingX = [-477, -514, -530, -545]
export const sweepX = pickingX[1]
const rightOrder = ['p', 'i', 'm', 'a']
const pickOffset = (p: Pose) => (p.step.action === 'palm' ? -71 : 0)
export function stroke(p: Pose) {
  // 未写扫向的五、六弦齐响以快速下扫示意，避免把数根同响低音弦同时分给一根拇指。
  const fullChord = p.plucks.length > 4 && !p.gap && p.step.action !== 'tap'
  return fullChord || !!p.step.stroke || p.step.technique === 'strum' || p.step.technique === 'roll'
}
// 光效、弦振动和手势共享过弦时刻。连奏只激发左手落点，空挥和未实际扫到的弦不触发。
export function stringStrike(m: Moment, string: number) {
  const { pose, seconds, duration } = m
  const { step } = pose
  if (step.rest || step.hold || !step.notes.some((p) => p.string === string && !p.unknownFret)) return
  if (pose.linkedStrings.includes(string)) return { age: seconds }
  const i = pose.plucks.findIndex((p) => p.string === string)
  if (i < 0) return
  if (step.action === 'tremolo') {
    const k = Math.min(2, Math.floor(3 * m.phase))
    return { age: seconds - (k * duration) / 3, pickX: pickingX[3 - k] }
  }
  const finger = stroke(pose) ? 1 : rightOrder.indexOf(pose.plucks[i].code)
  return { age: seconds - i * pose.gap, pickX: pickingX[finger] + pickOffset(pose) }
}

// 滑音尚在移动时从本拍起点画到当前指腹，落稳后用上一拍起点淡出。两根弦各算各的。
export function slideTrail(m: Moment, string: number, capo: number, x: number) {
  const { pose, next } = m
  const source = next?.link === 'slide' && next.linkedStrings.includes(string) ? pose.fingers : undefined
  const previous = pose.linkedStrings.includes(string) ? pose.slideFrom : undefined
  const match = (f: Contact) => f.active && string <= f.string && string >= f.to
  const origin = source?.find(match)
  if (origin) {
    const from = landingX(origin, capo)
    if (Math.abs(x - from) > 0.3) return { from, power: 1 }
  }
  const tail = previous?.find(match)
  if (tail && m.seconds < 0.33) return { from: landingX(tail, capo), power: 1 - smooth(m.seconds / 0.33) }
}

// 先给每根右手手指定一个自然休息位，再按实际过弦时刻计算触弦、收指和回位。
function pick(pose: Pose, seconds: number, duration: number, playing: boolean) {
  const { action } = pose.step
  const direction = pose.step.stroke === 'up' ? -1 : 1
  const sweeping = stroke(pose),
    rolling = pose.step.technique === 'roll'
  const palm = action === 'palm',
    slap = action === 'tap'
  const x = -532 + pickOffset(pose)
  const first = pose.plucks[0]?.string ?? (direction === 1 ? 6 : 1)
  const last = pose.plucks.at(-1)?.string ?? (direction === 1 ? 1 : 6)
  const sweepDuration = Math.max(0.08, (pose.plucks.length - 1) * pose.gap + 0.04)
  const sweepProgress = playing ? limit(seconds / sweepDuration) : 0.38
  const from = stringY(first, x),
    to = stringY(last, x) - direction * 13
  const sweep = lerp(from, to, 1 - (1 - sweepProgress) ** 1.3)
  const angle = 0.47 + (sweeping ? 0.29 * direction * (0.5 - sweepProgress) : 0)
  const along = v(Math.sin(angle), -Math.cos(angle), 0),
    lateral = v(Math.cos(angle), Math.sin(angle), 0)
  const recoil = playing && (pose.plucks.length || slap) ? Math.sin(Math.PI * limit(seconds / 0.27)) : 0
  const origin = v(x - 11, 23 + recoil * 2, 49 + (palm ? -22 : 0))
  if (sweeping) {
    origin.y += sweep * 0.83
    origin.z += smooth((sweepProgress - 0.65) / 0.35) * 6
  }
  if (slap) origin.z -= 16 * (1 - recoil)
  const digits: Joint[][] = []
  const tips: { code: string; tip: Joint; string: number; intensity: number }[] = []
  for (let i = 0; i < rightOrder.length; i++) {
    const code = rightOrder[i]
    const targets = pose.plucks.flatMap((p, k) =>
      p.code === code ? [{ s: p.string, at: k * pose.gap }] : [],
    )
    const home = [5, 3, 2, 1][i]
    if (action === 'tremolo') {
      targets.length = 0
      if (i > 0 && i < 4) targets.push({ s: 1, at: ((3 - i) * duration) / 3 })
    }
    // 琶音里同一根拇指会依次拨多根低音弦，两个触点间沿弦组平滑移动。
    let s = targets[0]?.s ?? home
    for (let j = 1; pose.gap > 0 && j < targets.length; j++) {
      const prev = targets[j - 1]
      s = lerp(s, targets[j].s, smooth((seconds - prev.at) / (targets[j].at - prev.at)))
    }
    const start = targets[0]?.at ?? 0
    const age = seconds - (targets.at(-1)?.at ?? 0)
    // 只有真正拨过弦的手指才收指。休止和其他手指拨弦时保持预备姿势。
    const progress =
      playing && targets.length && !slap && !sweeping ? limit(age / Math.min(0.24, duration * 0.68)) : 0
    const lift = Math.sin(progress * Math.PI)
    let active = targets.length > 0 && (!playing || seconds >= start)
    const targetX = pickingX[i] + x + 532
    const tip = v(targetX, stringY(s, targetX), stringZ(targetX) + 6)
    const rest = active ? 0 : targets.length ? 8 * (1 - smooth(1 + (seconds - start) / 0.095)) : 8
    tip.z += rest + lift * 11 + smooth(progress) * 7
    tip.y += (i === 0 ? -1 : 1) * lift * 10
    if (sweeping) {
      // 每次空挥与实扫共用手腕轨迹，只让指尖离弦。轮扫按无名指、中指、食指依次展开。
      const startTime = (3 - i) * 0.038
      const roll = rolling && i > 0 && i < 4
      const u = roll ? smooth((seconds - startTime + 0.02) / 0.125) : sweepProgress
      active = !pose.step.hold && (roll ? u > 0.04 && u < 0.98 : i === 1 && !rolling)
      tip.y = roll ? lerp(from, to, u) : sweep + (i === 0 ? 15 : -(i - 1) * 7)
      tip.z =
        stringZ(tip.x) +
        6 +
        (roll ? 11 * Math.abs(2 * u - 1) : i === 1 ? 0 : 12) +
        (pose.step.hold ? 12 : 0) +
        smooth((u - 0.7) / 0.3) * 9
    }
    if (slap) {
      active = i === 0
      tip.z += 12
      if (i === 0) {
        tip.y = 18
        tip.z = 11 + recoil * 18
      }
    }
    if (i === 0) {
      const base = origin
        .clone()
        .addScaledVector(along, -37)
        .addScaledVector(lateral, 23)
        .add(v(0, 0, -10))
      digits.push([
        base,
        base
          .clone()
          .lerp(tip, 0.38)
          .add(v(8, 3, 0)),
        base
          .clone()
          .lerp(tip, 0.7)
          .add(v(5, 1, 1)),
        tip,
      ])
    } else {
      const base = origin.clone().addScaledVector(lateral, fingerOffsets[i])
      digits.push(curledFinger(base, tip, i, 'right'))
    }
    if (active) tips.push({ tip, string: s, code, intensity: playing ? 1 - progress : 1 })
  }
  digits.push(pinky(origin, lateral, digits[3]))
  return { rig: { origin, along, lateral, digits }, tips }
}

export function rightHand(m: Moment) {
  const { pose, next, seconds, playing, duration } = m
  const now = pick(pose, seconds, duration, playing)
  // 回程接到下一次实际触弦位置，循环收尾也不把手腕瞬移回起点。
  const span = Math.min(duration * 0.46, stroke(pose) || (next && stroke(next)) ? 0.29 : 0.16)
  if (playing && next && seconds > duration - span) {
    const ready = pick(next, 0, duration, true)
    const t = smooth((duration - seconds) / span)
    blendRig(ready.rig, now.rig, t, 'right')
  }
  return now
}
// 点谱跳转时也从上一个已显示的手形抬指过渡，避免忽然换成另一只手。
export function blendRig(old: Rig, rig: Rig, t: number, hand: 'left' | 'right') {
  rig.origin.lerp(old.origin, 1 - t)
  rig.along.lerp(old.along, 1 - t).normalize()
  rig.lateral.lerp(old.lateral, 1 - t).normalize()
  const moveJoint = (p: Joint, last: Joint, lift: boolean) => {
    const height = lift ? Math.min(9, last.distanceTo(p) * 0.32) * Math.sin(Math.PI * t) : 0
    p.lerp(last, 1 - t)
    p.z += height
  }
  rig.digits.forEach((digit, i) => {
    // 点谱跨把位时，拇指沿琴颈表面走，避免用直线插值穿过接头。
    if (hand === 'left') {
      if (i === 0) {
        rig.digits[0] = frettingThumb(rig.origin)
        return
      }
      // 点谱时保留留指的接触点，沿指尖到指根还原每一节的长度。
      digit.forEach((p, j) => moveJoint(p, old.digits[i][j], j > 0))
      for (let j = 2; j >= 0; j--) {
        digit[j]
          .sub(digit[j + 1])
          .setLength(fingerLengths[i][j])
          .add(digit[j + 1])
      }
      return
    }
    // 右手换动作时只插值手掌和指尖。直接混合各个关节会让指骨在过渡中变短。
    if (i > 0) {
      if (i === 4) {
        rig.digits[i] = pinky(rig.origin, rig.lateral, rig.digits[3])
        return
      }
      const base = rig.origin.clone().addScaledVector(rig.lateral, fingerOffsets[i])
      const tip = digit[3]
      moveJoint(tip, old.digits[i][3], true)
      rig.digits[i] = curledFinger(base, tip, i, 'right')
      return
    }
    digit.forEach((p, j) => moveJoint(p, old.digits[i][j], false))
  })
}
