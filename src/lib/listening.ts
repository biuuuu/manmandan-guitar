import { PitchDetector } from 'pitchy'
import { frets, nameOf, pitch, strings } from './music.ts'

export const tuning = [...strings].reverse().map((string) => ({ string, ...pitch({ string, fret: 0 }) }))
export const centsBetween = (hz: number, reference: number) => 1200 * Math.log2(hz / reference)
export function closestString(hz: number) {
  return tuning.reduce((best, t) =>
    Math.abs(centsBetween(hz, t.frequency)) < Math.abs(centsBetween(hz, best.frequency)) ? t : best,
  )
}
export const nearestNote = (hz: number) => nameOf(Math.round(69 + 12 * Math.log2(hz / 440)))
export const locations = (midi: number) =>
  strings.flatMap((string) => frets.map((fret) => ({ string, fret }))).filter((p) => pitch(p).midi === midi)
export type Reading = { hz: number; level: number }

const detectors = new Map<number, PitchDetector<Float32Array>>()
function getDetector(length: number) {
  let detector = detectors.get(length)
  if (!detector) {
    detector = PitchDetector.forFloat32Array(length)
    detector.minVolumeAbsolute = 0.003
    detectors.set(length, detector)
  }
  return detector
}

// 使用 pitchy 的 McLeod Pitch Method（MPM）估算基频并输出清晰度评分，减少弱音和泛音误判。
export function detect(samples: Float32Array, rate: number): Reading {
  const size = samples.length
  let sum = 0,
    squares = 0
  for (let i = 0; i < size; i++) {
    const v = samples[i]
    sum += v
    squares += v * v
  }
  const level = Math.sqrt(Math.max(0, squares / size - (sum / size) ** 2))
  const noPitch = { hz: 0, level }
  if (level < 0.003 || size < 64) return noPitch
  const [hz, clarity] = getDetector(size).findPitch(samples, rate)
  return clarity >= 0.85 && hz >= 64 && hz <= 660 ? { hz, level } : noPitch
}
// 连续三帧稳定才推进。长音只算一次，同音需要先消音或出现一次清楚的新起音。
export function noteGate() {
  let frames = 0,
    last = 0,
    quiet = 0,
    low = Infinity
  return (reading: Reading, target: number) => {
    const { hz, level } = reading
    if (!hz) {
      if (++quiet >= 2) last = 0
      frames = 0
      return false
    }
    quiet = 0
    if (last === target) {
      low = Math.min(low, level)
      if (level < Math.max(0.006, low * 1.9)) return false
      last = 0
    }
    if (Math.abs(centsBetween(hz, target)) > 40) {
      frames = 0
      return false
    }
    if (++frames < 3) return false
    low = level
    last = target
    frames = 0
    return true
  }
}

// 同一目标音连续三次弹偏才建议循环。一次持续发声只算一次，误差短于三帧或余音抖动忽略。
export function repeatedMiss() {
  let misses = 0,
    quiet = 0,
    frames = 0,
    armed = true,
    last = 0
  return ({ hz }: Reading, target: number) => {
    if (!hz) {
      frames = 0
      if (++quiet >= 2) armed = true
      return false
    }
    quiet = 0
    if (!armed) return false
    if (Math.abs(centsBetween(hz, target)) <= 40) {
      frames = 0
      return false
    }
    if (!last || Math.abs(centsBetween(hz, last)) > 40) frames = 0
    last = hz
    if (++frames < 3) return false
    armed = false
    return ++misses === 3
  }
}
