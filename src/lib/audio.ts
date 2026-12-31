import { CacheStorage, Soundfont, type NoteHandle } from 'smplr'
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
  voices = new Map<number, { node: AudioBufferSourceNode; gain: GainNode; start: number }[]>()
  sampleVoices = new Map<number, { handle: NoteHandle; start: number }[]>()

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
  private damp(key: number, time: number) {
    for (const { node, gain, start } of this.voices.get(key) ?? []) {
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
  private sound(key: number, buffer: AudioBuffer, time: number, level = 1) {
    const ctx = this.ctx!
    const node = ctx.createBufferSource()
    node.buffer = buffer
    const gain = ctx.createGain()
    gain.gain.value = level
    // 正数是弦号，0 是节拍，-1 是伴奏。各组可以分别停止或清除预排音。
    const bus = key === 0 ? this.clickOutput : key === -1 ? this.backingOutput : this.guitarOutput
    node.connect(gain).connect(bus!)
    const list = this.voices.get(key) ?? []
    const voice = { node, gain, start: time }
    list.push(voice)
    this.voices.set(key, list)
    node.onended = () => {
      list.splice(list.indexOf(voice), 1)
      gain.disconnect()
    }
    node.start(time)
  }
  private realPluck(note: Position, time: number, stroke?: Step['stroke'], capo = 0) {
    const sampler = this.sampler!
    const velocity = stroke === 'up' ? 68 : stroke === 'down' ? 96 : 112
    const midi = pitch(note, capo).midi
    const handle = sampler.start({
      note: midi,
      time,
      velocity,
      duration: 3.3,
      onEnded: () => {
        const list = this.sampleVoices.get(note.string)
        if (!list) return
        const idx = list.findIndex((v) => v.handle === handle)
        if (idx >= 0) list.splice(idx, 1)
      },
    })
    const list = this.sampleVoices.get(note.string) ?? []
    list.push({ handle, start: time })
    this.sampleVoices.set(note.string, list)
  }
  pluck(notes: Position[], time = this.now, stroke?: Step['stroke'], gap = stroke ? 0.018 : 0, capo = 0) {
    // 扫弦按右手经过琴弦的顺序依次发声，上扫更轻。指弹双音仍在同一时刻响起。
    const level = stroke === 'up' ? 0.5 : stroke === 'down' ? 0.8 : 1
    const useSampler = this.realGuitar && this.timbreStatus === 'ready' && !!this.sampler
    notes.forEach((n, i) => {
      // 原谱没有给出品位时保留节奏，但不能把占位值当成空弦发声。
      if (n.unknownFret) return
      const at = time + i * gap
      // 一根弦重新拨响时消掉之前的余音，其他弦保留共鸣。
      this.damp(n.string, at)
      if (useSampler) this.realPluck(n, at, stroke, capo)
      else this.sound(n.string, this.sample(n, capo), at, level)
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
