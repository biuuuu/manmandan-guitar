import { pitch, type Position, type Step } from './music.ts'

// 用音频时钟调度每次拨弦。界面重绘即使稍晚，也不会改变音与音之间的距离。
class GuitarAudio {
  ctx?: AudioContext
  output?: GainNode
  volume = 0.78
  cache = new Map<number, AudioBuffer>()
  voices = new Map<number, { node: AudioBufferSourceNode; gain: GainNode; start: number }[]>()

  enable() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.output = this.ctx.createGain()
      this.output.gain.value = this.volume
      this.output.connect(this.ctx.destination)
    }
    if (this.ctx.state !== 'running') return this.ctx.resume()
    return Promise.resolve()
  }
  setVolume(n: number) {
    this.volume = n
    if (this.ctx) this.output?.gain.setTargetAtTime(n, this.ctx.currentTime, 0.01)
  }
  get now() {
    return this.ctx?.currentTime ?? 0
  }
  private sample(pos?: Position, accent = false, sub = false) {
    const tone = pos && pitch(pos)
    const id = tone?.midi ?? (sub ? -3 : accent ? -2 : -1)
    const cached = this.cache.get(id)
    if (cached) return cached
    const ctx = this.ctx!
    const rate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, Math.ceil(rate * (tone ? 3.3 : 0.06)), rate)
    const data = buffer.getChannelData(0)
    if (!tone) {
      // 细分音更轻、更短，方便练八分音符时听清每个正拍。
      const frequency = sub ? 730 : accent ? 1460 : 980
      for (let i = 0; i < data.length; i++) {
        const t = i / rate
        data[i] =
          (sub ? 0.13 : 0.22) * Math.sin(2 * Math.PI * frequency * t) * Math.exp(-(sub ? 145 : 105) * t)
      }
    } else {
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
  }
  private sound(key: number, buffer: AudioBuffer, time: number, level = 1) {
    const ctx = this.ctx!
    const node = ctx.createBufferSource()
    node.buffer = buffer
    const gain = ctx.createGain()
    gain.gain.value = level
    node.connect(gain).connect(this.output!)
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
  pluck(notes: Position[], time = this.now, stroke?: Step['stroke'], gap = stroke ? 0.018 : 0) {
    // 扫弦按右手经过琴弦的顺序依次发声，上扫更轻。指弹双音仍在同一时刻响起。
    const level = stroke === 'up' ? 0.5 : stroke === 'down' ? 0.8 : 1
    notes.forEach((n, i) => {
      const at = time + i * gap
      // 一根弦重新拨响时消掉之前的余音，其他弦保留共鸣。
      this.damp(n.string, at)
      this.sound(n.string, this.sample(n), at, level)
    })
  }
  click(accent: boolean, time: number, sub = false) {
    this.sound(0, this.sample(undefined, accent, sub), time)
  }
  stop() {
    for (const key of this.voices.keys()) this.damp(key, this.now)
  }
}
export const audio = new GuitarAudio()
