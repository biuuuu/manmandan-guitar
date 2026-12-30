import type { ClickSound } from './click.ts'

export const signatures = ['2/4', '3/4', '4/4', '6/8'] as const
export type Meter = (typeof signatures)[number]
export type MetronomeSettings = {
  sound: ClickSound
  clickVolume: number
  clickMuted: boolean
  bpm: number
  meter: Meter
  division: number
  accent: boolean
  ramp: boolean
  every: number
  increment: number
  limit: number
  gaps: boolean
  audible: number
  silent: number
}
export const defaultMetronome: MetronomeSettings = {
  sound: '电子',
  clickVolume: 80,
  clickMuted: false,
  bpm: 60,
  meter: '4/4',
  division: 1,
  accent: true,
  ramp: false,
  every: 4,
  increment: 2,
  limit: 90,
  gaps: false,
  audible: 3,
  silent: 1,
}
export const minBpm = 30,
  maxBpm = 240
export const safeBpm = (n: number) => Math.max(minBpm, Math.min(maxBpm, Math.round(n)))

// 6/8 按两个附点四分音符打大拍，每大拍三个八分音符。其他拍号按四分音符打拍。
export function meterGrid({ meter, division }: MetronomeSettings) {
  const beats = meter === '6/8' ? 2 : Number(meter[0])
  const parts = meter === '6/8' ? 3 : division
  return { beats, parts, total: beats * parts }
}

export function pulseType(index: number, options: MetronomeSettings) {
  const { parts, total } = meterGrid(options)
  if (index % parts) return 'sub'
  return index % total === 0 && options.accent ? 'accent' : 'beat'
}

// 连续点按取最近四个间隔的平均值。停顿后重新起算，避免上一轮速度影响本次估计。
export function tapTempo(previous: number[], time: number) {
  const last = previous.at(-1)
  const times = last === undefined || time - last > 2200 ? [time] : [...previous.slice(-4), time]
  const elapsed = time - times[0]
  return { times, bpm: elapsed > 0 ? safeBpm((60000 * (times.length - 1)) / elapsed) : null }
}

// 以累计的小节数推算实际速度，保留起始 BPM，停止后再开始仍能从慢速练起。
export function barPlan(step: number, settings: MetronomeSettings) {
  const bar = Math.floor(step / meterGrid(settings).total)
  const { bpm, ramp, every, increment, limit, gaps, audible, silent } = settings
  return {
    bar,
    bpm: ramp ? Math.min(Math.max(bpm, limit), bpm + Math.floor(bar / every) * increment) : bpm,
    quiet: gaps && bar % (audible + silent) >= audible,
  }
}
