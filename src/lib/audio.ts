import { CacheStorage, Soundfont, type NoteHandle } from 'smplr'
import type { LegatoLink } from './articulation.ts'
import { clickDrums, createClick, type ClickSound } from './click.ts'
import { loadDrums } from './drums.ts'
import { defaultMix, makeGroove, ticksPerBeat, type Mix, type Drum } from './groove.ts'
import { defaultMetronome } from './rhythm.ts'
import { pitch, type Position, type Step } from './music.ts'

export type TimbreStatus = 'idle' | 'loading' | 'ready' | 'error'

// 民谣吉他常用音域（6 弦空弦 E2 到 1 弦高把位含变调夹），按需加载加快首屏采样准备。
const GUITAR_MIDI_RANGE = Array.from({ length: 41 }, (_, i) => 40 + i)

const isWebOrigin = () => typeof location !== 'undefined' && /^https?:$/.test(location.protocol)

// 用音频时钟调度每次拨弦。界面重绘即使稍晚，也不会改变音与音之间的距离。
// 在线访问时懒加载 smplr 钢弦木吉他采样并通过 Cache API 缓存；离线或未就绪时无缝回退内置合成音色。
class GuitarAudio {
  ctx?: AudioContext
  output?: GainNode
  private clickOutput?: GainNode
  private guitarOutput?: GainNode
  private backingOutput?: GainNode
  private mix = defaultMix
  private kit?: Map<Drum, AudioBuffer>
  private loadingDrums?: Promise<void>
  private patterns = new Map<string, ReturnType<typeof makeGroove>>()
  private clickVolume = defaultMetronome.clickVolume / 100
  private clickSound: ClickSound = defaultMetronome.sound
  private previewId = 0
  private clicks = new Map<string, AudioBuffer>()
  volume = 0.78
  realGuitar = isWebOrigin()
  timbreStatus: TimbreStatus = 'idle'
  private sampler?: Soundfont
  private loadPromise?: Promise<void>
  private listeners = new Set<(status: TimbreStatus) => void>()
  cache = new Map<number, AudioBuffer>()
  harmonicCache = new Map<number, AudioBuffer>()
  legatoCache = new Map<number, AudioBuffer>()
  voices = new Map<
    number,
    {
      node: AudioBufferSourceNode
      gain: GainNode
      start: number
      baseFret: number
      rate: number
      staccato: boolean
      damped?: boolean
    }[]
  >()
  sampleVoices = new Map<
    number,
    { handle: NoteHandle; start: number; baseFret: number; staccato: boolean }[]
  >()

  private setStatus(status: TimbreStatus) {
    if (this.timbreStatus === status) return
    this.timbreStatus = status
    for (const fn of this.listeners) fn(status)
  }
  getTimbreStatus(): TimbreStatus {
    return this.timbreStatus
  }
  subscribeTimbre(listener: (status: TimbreStatus) => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  setRealGuitar(enabled: boolean) {
    this.realGuitar = enabled
    if (enabled && this.ctx && this.timbreStatus === 'idle') {
      void this.ensureSampler()
    }
  }
  private ensureSampler(): Promise<void> {
    if (!this.realGuitar || !this.ctx || !this.output) return Promise.resolve()
    if (this.timbreStatus === 'ready') return Promise.resolve()
    if (this.loadPromise) return this.loadPromise
    this.setStatus('loading')
    const storage =
      typeof caches !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext
        ? CacheStorage()
        : undefined
    const inst = Soundfont(this.ctx, {
      instrument: 'acoustic_guitar_steel',
      kit: 'MusyngKite',
      destination: this.guitarOutput!,
      ...(storage ? { storage } : {}),
      notesToLoad: {
        notes: GUITAR_MIDI_RANGE,
        fallback: 'nearest',
      },
    })
    this.sampler = inst
    this.loadPromise = inst.ready
      .then(() => {
        this.setStatus('ready')
      })
      .catch(() => {
        this.sampler = undefined
        this.loadPromise = undefined
        this.setStatus('error')
      })
    return this.loadPromise
  }

  enable({ guitar = true, backing = false } = {}) {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.output = this.ctx.createGain()
      this.output.gain.value = this.volume
      this.output.connect(this.ctx.destination)
      // 吉他、节拍、伴奏三路并联，再接总音量。切换真琴采样后仍然走同一个吉他通道。
      this.guitarOutput = this.ctx.createGain()
      this.guitarOutput.gain.value = this.mix.guitarVolume / 100
      this.guitarOutput.connect(this.output)
      this.backingOutput = this.ctx.createGain()
      this.backingOutput.gain.value = this.mix.enabled ? this.mix.backingVolume / 100 : 0
      this.backingOutput.connect(this.output)
      this.clickOutput = this.ctx.createGain()
      this.clickOutput.gain.value = this.clickVolume
      this.clickOutput.connect(this.output)
    }
    const resumed = this.ctx.state !== 'running' ? this.ctx.resume() : Promise.resolve()
    if (guitar && this.realGuitar && this.timbreStatus === 'idle') {
      void this.ensureSampler()
    }
    // 第一次打拍或播放前完成解码，预备拍和第一拍都不受加载耗时影响。
    if (backing && !this.kit) {
      this.loadingDrums ??= loadDrums(this.ctx)
        .then((kit) => {
          this.kit = kit
        })
        .finally(() => {
          this.loadingDrums = undefined
        })
      return Promise.all([resumed, this.loadingDrums]).then(() => undefined)
    }
    return resumed
  }
  setMix(mix: Mix) {
    this.mix = mix
    this.guitarOutput?.gain.setTargetAtTime(mix.guitarVolume / 100, this.now, 0.008)
    this.backingOutput?.gain.setTargetAtTime(mix.enabled ? mix.backingVolume / 100 : 0, this.now, 0.008)
  }
  // 每次只排当前细分格的敲击，切换风格不重启时钟，也不会把上一小节提前排完。
  drumTick(beat: number, slot: number, beats: number, compound: boolean, time: number) {
    if (!this.kit || !this.mix.enabled || !this.mix.backingVolume) return
    const key = this.mix.style + ':' + beats + ':' + compound
    let pattern = this.patterns.get(key)
    if (!pattern) {
      pattern = makeGroove(this.mix.style, beats, compound)
      this.patterns.set(key, pattern)
    }
    for (const hit of pattern[beat * ticksPerBeat + slot]) {
      const sample = this.kit.get(hit.drum)
      if (sample) this.sound(-1, sample, time, hit.level)
    }
  }
  stopDrums() {
    this.damp(-1, this.now)
  }
  setClick(sound: ClickSound, volume: number) {
    this.clickSound = sound
    this.clickVolume = volume
    this.clickOutput?.gain.setTargetAtTime(volume, this.now, 0.006)
  }
  setVolume(n: number) {
    this.volume = n
    if (this.ctx) this.output?.gain.setTargetAtTime(n, this.ctx.currentTime, 0.01)
  }
  get now() {
    return this.ctx?.currentTime ?? 0
  }
  private sample(pos: Position, capo = 0) {
    const tone = pitch(pos, capo)
    const id = tone.midi
    const cached = this.cache.get(id)
    if (cached) return cached
    const ctx = this.ctx!
    const rate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, Math.ceil(rate * 3.3), rate)
    const data = buffer.getChannelData(0)
    // 拨弦练习音由一组衰减速度不同的泛音组成。递推正弦，避免每个采样点都调用三角函数。
    const f = tone.frequency
    for (let h = 1; h <= 17; h++) {
      const w = (2 * Math.PI * f * h * Math.sqrt(1 + 0.000026 * h * h)) / rate
      const decay = Math.exp(-(1.42 + f * 0.0015 + h * 0.54) / rate)
      const k = 2 * decay * Math.cos(w)
      let a = 0,
        b = (0.36 * Math.sin(0.64 * h) * Math.sin(w)) / h ** 1.25
      for (let i = 0; i < data.length; i++) {
        data[i] += b
        const next = k * b - decay * decay * a
        a = b
        b = next
      }
    }
    // 起音带一点拨片摩擦声，尾部渐弱，避免循环时产生咔哒声。
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      if (t < 0.025) data[i] += (Math.random() - 0.5) * 0.066 * Math.exp(-170 * t)
      data[i] *= Math.min(1, t * 470, (data.length - i) / (0.1 * rate))
    }
    this.cache.set(id, buffer)
    return buffer
  }
  private harmonicSample(pos: Position, capo = 0) {
    const tone = pitch(pos, capo)
    const id = tone.midi
    const cached = this.harmonicCache.get(id)
    if (cached) return cached
    const ctx = this.ctx!
    const rate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, Math.ceil(rate * 3.8), rate)
    const data = buffer.getChannelData(0)
    // 自然泛音接近纯净正弦钟声，保留极轻的高次泛音，去掉拨片摩擦音头。
    const f = tone.frequency
    const partials: [number, number, number][] = [
      [1, 0.56, 1.05],
      [2, 0.14, 2.1],
      [3, 0.04, 3.3],
    ]
    for (const [h, amp, decayRate] of partials) {
      const w = (2 * Math.PI * f * h) / rate
      const decay = Math.exp(-decayRate / rate)
      const k = 2 * decay * Math.cos(w)
      let a = 0,
        b = amp * Math.sin(w)
      for (let i = 0; i < data.length; i++) {
        data[i] += b
        const next = k * b - decay * decay * a
        a = b
        b = next
      }
    }
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      data[i] *= Math.min(1, t * 180, (data.length - i) / (0.15 * rate))
    }
    this.harmonicCache.set(id, buffer)
    return buffer
  }
  private legatoSample(pos: Position, capo = 0) {
    const tone = pitch(pos, capo)
    const id = tone.midi
    const cached = this.legatoCache.get(id)
    if (cached) return cached
    const ctx = this.ctx!
    const rate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, Math.ceil(rate * 2.6), rate)
    const data = buffer.getChannelData(0)
    // 击勾弦余音已衰减时的柔和兜底：不加拨片噪声，保留较温润的起音。
    const f = tone.frequency
    for (let h = 1; h <= 12; h++) {
      const w = (2 * Math.PI * f * h * Math.sqrt(1 + 0.000026 * h * h)) / rate
      const decay = Math.exp(-(1.65 + f * 0.0015 + h * 0.6) / rate)
      const k = 2 * decay * Math.cos(w)
      let a = 0,
        b = (0.3 * Math.sin(0.64 * h) * Math.sin(w)) / h ** 1.35
      for (let i = 0; i < data.length; i++) {
        data[i] += b
        const next = k * b - decay * decay * a
        a = b
        b = next
      }
    }
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      data[i] *= Math.min(1, t * 120, (data.length - i) / (0.12 * rate))
    }
    this.legatoCache.set(id, buffer)
    return buffer
  }
  private damp(key: number, time: number) {
    for (const v of this.voices.get(key) ?? []) {
      const { node, gain, start } = v
      v.damped = true
      // 停止时直接撤销预排但尚未发声的点，避免切换页面后多响一下。
      if (start >= time) {
        node.stop(time)
        continue
      }
      gain.gain.cancelScheduledValues(time)
      gain.gain.setTargetAtTime(0, time, 0.008)
      node.stop(time + 0.04)
    }
    for (const { handle, start } of this.sampleVoices.get(key) ?? []) {
      if (start >= time) handle.stop(time)
      else handle.fadeTo(-100, 0.04, time)
    }
    this.sampleVoices.delete(key)
  }
  private sound(key: number, buffer: AudioBuffer, time: number, level = 1, staccato = false, baseFret = 0) {
    const ctx = this.ctx!
    const node = ctx.createBufferSource()
    node.buffer = buffer
    const gain = ctx.createGain()
    gain.gain.value = level
    // 正数是弦号，0 是节拍，-1 是伴奏。各组可以分别停止或清除预排音。
    const bus = key === 0 ? this.clickOutput : key === -1 ? this.backingOutput : this.guitarOutput
    node.connect(gain).connect(bus!)
    const list = this.voices.get(key) ?? []
    const voice: {
      node: AudioBufferSourceNode
      gain: GainNode
      start: number
      baseFret: number
      rate: number
      staccato: boolean
      damped?: boolean
    } = { node, gain, start: time, baseFret, rate: 1, staccato }
    list.push(voice)
    this.voices.set(key, list)
    node.onended = () => {
      const idx = list.indexOf(voice)
      if (idx >= 0) list.splice(idx, 1)
      gain.disconnect()
    }
    node.start(time)
    if (staccato) {
      gain.gain.setTargetAtTime(0, time + 0.065, 0.012)
      node.stop(time + 0.13)
    }
  }
  private realPluck(
    note: Position,
    time: number,
    stroke?: Step['stroke'],
    capo = 0,
    staccato = false,
    velocityOverride?: number,
  ) {
    const sampler = this.sampler!
    const velocity = velocityOverride ?? (stroke === 'up' ? 68 : stroke === 'down' ? 96 : 112)
    const midi = pitch(note, capo).midi
    const handle = sampler.start({
      note: midi,
      time,
      velocity,
      duration: staccato ? 0.14 : 3.3,
      onEnded: () => {
        const list = this.sampleVoices.get(note.string)
        if (!list) return
        const idx = list.findIndex((v) => v.handle === handle)
        if (idx >= 0) list.splice(idx, 1)
      },
    })
    if (staccato) handle.fadeTo(-100, 0.03, time + 0.075)
    const list = this.sampleVoices.get(note.string) ?? []
    list.push({ handle, start: time, baseFret: note.fret, staccato })
    this.sampleVoices.set(note.string, list)
  }
  private glide(link: LegatoLink, time: number, duration: number, capo = 0, useSampler = false) {
    const maxAge = link.kind === 'slide' ? 1.4 : 0.65
    if (useSampler) {
      const list = this.sampleVoices.get(link.string)
      const prev = list?.at(-1)
      if (prev && !prev.staccato && time - prev.start <= maxAge) {
        prev.handle.glideTo(link.toFret - prev.baseFret, duration, time)
        return
      }
    } else {
      const list = this.voices.get(link.string)
      const prev = list ? [...list].reverse().find((v) => !v.damped) : undefined
      if (prev && !prev.staccato && time - prev.start <= maxAge) {
        const targetRate = 2 ** ((link.toFret - prev.baseFret) / 12)
        const pr = prev.node.playbackRate
        pr.cancelScheduledValues(time)
        pr.setValueAtTime(prev.rate, time)
        pr.exponentialRampToValueAtTime(targetRate, time + duration)
        prev.rate = targetRate
        return
      }
    }
    // 起始音已衰减完或被断音收住时，退回轻柔连奏起音，确保目标音仍清楚可闻。
    const target: Position = { string: link.string, fret: link.toFret }
    this.damp(link.string, time)
    if (useSampler) {
      this.realPluck(target, time, undefined, capo, false, link.kind === 'hammer' ? 58 : 66)
    } else {
      this.sound(
        link.string,
        this.legatoSample(target, capo),
        time,
        link.kind === 'hammer' ? 0.5 : 0.62,
        false,
        link.toFret,
      )
    }
  }
  pluck(
    notes: Position[],
    time = this.now,
    stroke?: Step['stroke'],
    gap = stroke ? 0.018 : 0,
    capo = 0,
    staccato = false,
    links: LegatoLink[] = [],
    glideSeconds = 0.08,
  ) {
    // 扫弦按右手经过琴弦的顺序依次发声，上扫更轻。指弹双音仍在同一时刻响起。
    const level = stroke === 'up' ? 0.5 : stroke === 'down' ? 0.8 : 1
    const useSampler = this.realGuitar && this.timbreStatus === 'ready' && !!this.sampler
    const linkByString = new Map(links.map((link) => [link.string, link]))
    notes.forEach((n, i) => {
      // 原谱没有给出品位时保留节奏，但不能把占位值当成空弦发声。
      if (n.unknownFret) return
      const at = time + i * gap
      const link = linkByString.get(n.string)
      if (link && n.fret === link.toFret && !n.harmonic) {
        const dur = link.kind === 'slide' ? Math.max(0.045, Math.min(0.14, glideSeconds)) : 0.013
        this.glide(link, at, dur, capo, useSampler)
        return
      }
      // 一根弦重新拨响时消掉之前的余音，其他弦保留共鸣。
      this.damp(n.string, at)
      if (n.harmonic === 'natural') {
        this.sound(n.string, this.harmonicSample(n, capo), at, level, staccato, n.fret)
      } else if (useSampler) {
        this.realPluck(n, at, stroke, capo, staccato)
      } else {
        this.sound(n.string, this.sample(n, capo), at, level, staccato, n.fret)
      }
    })
  }
  click(accent: boolean, time: number, sub = false, sound = this.clickSound) {
    const kind = sub ? 'sub' : accent ? 'accent' : 'beat'
    const key = sound + ':' + kind
    let buffer = this.clicks.get(key)
    if (!buffer) {
      const ctx = this.ctx!
      const drum = clickDrums[sound]
      const recording = drum && this.kit?.get(drum)?.getChannelData(0)
      const data = createClick(ctx.sampleRate, sound, kind, recording)
      buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
      buffer.getChannelData(0).set(data)
      // 单音示例可以先于鼓组解码完成，避免把临时合成音缓存成正式音色。
      if (!drum || recording) this.clicks.set(key, buffer)
    }
    this.sound(0, buffer, time)
  }
  async previewClicks(sound: ClickSound, accent = true) {
    // 打开音频可能需要等待浏览器授权。切换音色、开始跟练或离开页面后，丢弃旧的试听请求。
    this.stopClicks()
    const id = this.previewId
    await this.enable({ guitar: false, backing: !!clickDrums[sound] })
    if (id !== this.previewId || document.hidden) return
    const start = this.now + 0.02
    this.click(accent, start, false, sound)
    this.click(false, start + 0.31, false, sound)
  }
  stopClicks() {
    this.previewId++
    this.damp(0, this.now)
  }
  stop() {
    this.previewId++
    const keys = new Set([...this.voices.keys(), ...this.sampleVoices.keys()])
    for (const key of keys) this.damp(key, this.now)
  }
}
export const audio = new GuitarAudio()
