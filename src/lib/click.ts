import type { Drum } from './groove.ts'

export const clickSounds = [
  '电子',
  '木鱼',
  '鼓棒',
  '牛铃',
  '踩镲',
  '响指',
  '拍手',
  '沙锤',
  '底鼓',
  '水滴',
] as const
export type ClickSound = (typeof clickSounds)[number]
export type ClickKind = 'accent' | 'beat' | 'sub'

// 取伴奏音源里的单次击打，重新塑形后仍从节拍通道播放，独立于伴奏的开关和音量。
export const clickDrums: Partial<Record<ClickSound, Drum>> = {
  响指: 'snap',
  拍手: 'clap',
  沙锤: 'shake',
  底鼓: 'kick',
}

// 按单次敲击的能量匹配音色，保留重拍、正拍、细分的强弱顺序。
// 细分比最快的 240 BPM 十六分音符间隔（62.5 ms）短，避免连成一片。
export function createClick(rate: number, sound: ClickSound, kind: ClickKind, recording?: Float32Array) {
  const sub = kind === 'sub'
  const accent = kind === 'accent'
  const data = new Float32Array(Math.ceil(rate * (sub ? 0.054 : 0.088)))
  const shift = sub ? 0.78 : accent ? 1.32 : 1
  // 录音已经按播放设备的采样率解码。重拍稍微升调，细分降调，线性插值避免变速时音色粗糙。
  const speed = (accent ? 1.16 : sub ? 0.92 : 1) * (sound === '底鼓' ? 1.35 : 1)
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
    let hit = 0
    if (recording) {
      const at = i * speed
      const j = Math.floor(at)
      if (j + 1 < recording.length) hit = recording[j] + (recording[j + 1] - recording[j]) * (at - j)
    }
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
      case '响指':
        // 手指碰到掌心的短共鸣让起音清楚，软限幅保留录音中较轻的尾音。
        sample = Math.tanh(hit * 5 + (Math.sin(p * 940) + 0.6 * noise) * Math.exp(-104 * t))
        break
      case '拍手': {
        // 手掌的几次接触集中在前 20 毫秒，避免重音落在拍点后面。
        const burst = t < 0.018 ? Math.exp(-320 * (t % 0.006)) : Math.exp(-68 * (t - 0.018))
        sample = Math.tanh(hit * 3 + 0.65 * noise * burst)
        break
      }
      case '沙锤':
        sample = Math.tanh((4 * hit + 0.18 * high) * (1 - Math.exp(-410 * t)) * Math.exp(-33 * t))
        break
      case '底鼓':
        // 下滑的鼓皮共振配一点槌头声，小扬声器也能听清拍点。
        sample =
          hit +
          (Math.sin(p * 92 + 5 * (1 - Math.exp(-160 * t))) + 0.36 * noise * Math.exp(-270 * t)) *
            Math.exp(-39 * t)
        break
      case '水滴': {
        // 气泡破裂的短上滑音，柔和起音后迅速衰减。
        const bubble = shift * (phase * 960 - 32 * (1 - Math.exp(-115 * t)))
        sample = Math.sin(bubble) * (1 - Math.exp(-570 * t)) * Math.exp(-49 * t)
        break
      }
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
