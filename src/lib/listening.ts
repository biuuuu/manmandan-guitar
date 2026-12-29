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
// 使用 YIN 的累计均值归一化差分。只比较与吉他单音有关的周期，取第一个足够深的谷，减少八度误判。
export function detect(samples: Float32Array, rate: number): Reading {
  const stride = Math.max(1, Math.round(rate / 12000))
  const sr = rate / stride
  const size = Math.floor(samples.length / stride)
  const buf = new Float32Array(size)
  let sum = 0,
    squares = 0
  for (let i = 0; i < size; i++) {
    let v = 0
    for (let j = 0; j < stride; j++) v += samples[i * stride + j]
    v /= stride
    buf[i] = v
    sum += v
    squares += v * v
  }
  const level = Math.sqrt(Math.max(0, squares / size - (sum / size) ** 2))
  const noPitch = { hz: 0, level }
  const max = Math.min(Math.floor(sr / 62), Math.floor(size / 3))
  if (level < 0.003 || max < 8) return noPitch
  const diff = new Float32Array(max + 1)
  const width = size - max
  let acc = 0
  for (let lag = 1; lag <= max; lag++) {
    let d = 0
    for (let j = 0; j < width; j++) {
      const delta = buf[j] - buf[j + lag]
      d += delta * delta
    }
    acc += d
    diff[lag] = acc > 0 ? (d * lag) / acc : 1
  }
  for (let k = Math.floor(sr / 680); k < max; k++) {
    const l = diff[k - 1],
      v = diff[k],
      r = diff[k + 1]
    if (v > 0.16 || v > l || v >= r) continue
    // 以相邻三个采样点拟合谷底，误差可小于一个采样间隔。
    const hz = sr / (k + (0.5 * (l - r)) / (l + r - 2 * v))
    return hz >= 64 && hz <= 660 ? { hz, level } : noPitch
  }
  return noPitch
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
