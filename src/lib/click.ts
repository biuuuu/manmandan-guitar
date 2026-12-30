export const clickSounds = ['电子', '木鱼', '鼓棒', '牛铃', '踩镲'] as const
export type ClickSound = (typeof clickSounds)[number]
export type ClickKind = 'accent' | 'beat' | 'sub'

// 按单次敲击的能量匹配音色，保留重拍、正拍、细分的强弱顺序。
// 细分比最快的 240 BPM 十六分音符间隔（62.5 ms）短，避免连成一片。
export function createClick(rate: number, sound: ClickSound, kind: ClickKind) {
  const sub = kind === 'sub'
  const accent = kind === 'accent'
  const data = new Float32Array(Math.ceil(rate * (sub ? 0.054 : 0.088)))
  const shift = sub ? 0.78 : accent ? 1.32 : 1
  let peak = 0,
    energy = 0
  // 固定噪声序列，切换音色或重开页面时鼓棒和踩镲的起音保持一致。
  let seed = 12345
  let previous = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const phase = 2 * Math.PI * t
    const p = phase * shift
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    const high = noise - previous
    previous = noise
    let sample: number
    switch (sound) {
      case '电子':
        sample = Math.sin(phase * (sub ? 730 : accent ? 1460 : 980)) * Math.exp(-62 * t)
        break
      case '木鱼':
        // 木腔的基音在敲击后略微下滑，第二个共振峰衰减得更快。
        sample =
          Math.sin(p * 665 + 1.4 * (1 - Math.exp(-210 * t))) * Math.exp(-52 * t) +
          0.48 * Math.sin(p * 1510) * Math.exp(-104 * t) +
          0.24 * high * Math.exp(-390 * t)
        break
      case '鼓棒':
        sample = (Math.sin(p * 1760) + 0.6 * Math.sin(p * 2910) + 0.88 * noise) * Math.exp(-108 * t)
        break
      case '牛铃':
        sample =
          (Math.sin(p * 545) + 0.72 * Math.sin(p * 812) + 0.22 * Math.sin(p * 1635)) * Math.exp(-37 * t)
        break
      case '踩镲':
        sample = (0.75 * high + 0.25 * Math.sin(p * 5210) + 0.21 * Math.sin(p * 7140)) * Math.exp(-55 * t)
        break
    }
    // 让波形从零起止，保留敲击的力度，同时避免截断产生杂音。
    const envelope = Math.min(1, t / 0.00035, (data.length - 1 - i) / (rate * 0.008))
    // 压低噪声的偶发尖峰，避免单个采样点把整个鼓棒或镲片的重拍压得太轻。
    const shaped = sound === '鼓棒' || sound === '踩镲' ? Math.tanh(sample * 2.4) : sample
    const v = shaped * envelope * (sub ? Math.exp(-27 * t) : 1)
    data[i] = v
    energy += v * v
    peak = Math.max(peak, Math.abs(v))
  }
  const target = sub ? 0.065 : accent ? 0.14 : 0.112
  const gain = Math.min(target * Math.sqrt((rate * 0.088) / energy), 0.84 / peak)
  for (let i = 0; i < data.length; i++) data[i] *= gain
  return data
}
