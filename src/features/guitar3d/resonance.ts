import * as T from 'three'
import { limit, smooth, stroke, sweepX, type Moment } from './motion.ts'
import { stringY } from './plan.ts'
import { stringZ } from './instrument.ts'

// 每根弦最多 60 段弦光、两束星尘和一条滑音轨迹。复用一个动态网格，
// 让主镜头和右手小窗共用同一批世界坐标，琴颈、琴体会自然遮住背面的光。
const capacity = 1024
const tau = 2 * Math.PI
const beam = 0,
  halo = 1,
  glint = 2,
  petal = 3
const seeds = Array.from({ length: 127 }, (_, i) => {
  const r = Math.sin((i + 1) * 78.23) * 43758.54
  return r - Math.floor(r)
})

export function createResonance(scene: T.Scene) {
  const geo = new T.BufferGeometry()
  const vertex = new T.BufferAttribute(new Float32Array(capacity * 4 * 3), 3).setUsage(T.DynamicDrawUsage)
  const fx = new T.BufferAttribute(new Float32Array(capacity * 4 * 3), 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', vertex)
  geo.setAttribute('effect', fx)
  const uv = [],
    faces = []
  for (let i = 0; i < capacity; i++) {
    const j = i * 4
    faces.push(j, j + 1, j + 2, j, j + 2, j + 3)
    uv.push(-1, -1, 1, -1, 1, 1, -1, 1)
  }
  geo.setIndex(faces)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const light = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 effect;
      varying vec3 detail;
      varying vec2 local;
      void main(){
        local=uv;
        detail=effect;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 detail;
      varying vec2 local;
      float bell(float d){return exp(-d*d);}
      void main(){
        vec2 p=abs(local);
        float r=length(p), hot=0., glow=0.;
        if(detail.x<.5){
          // 弦中央是细亮芯，外层柔光在相邻弦之前衰减。
          hot=bell(p.y*8.);
          glow=.54*bell(p.y*2.25);
        }else if(detail.x<1.5){
          glow=.83*bell(2.2*r)+.43*bell(3.7*r);
          hot=.88*bell(9.*r);
        }else if(detail.x<2.5){
          float flare=(bell(p.x*22.)+bell(p.y*22.))*bell(r*2.4);
          hot=bell(6.4*r)+.48*flare;
          glow=.42*bell(2.65*r);
        }else{
          float d=p.y*2.7+p.x*p.x;
          hot=1.-smoothstep(.57,1.,d);
          glow=.52*bell(r*1.9);
        }
        vec3 tint=mix(vec3(1.,.63,.21),vec3(.34,.83,.96),detail.y);
        vec3 core=mix(tint,vec3(1.,.98,.86),.72);
        float alpha=clamp((hot+glow)*detail.z,0.,1.);
        gl_FragColor=vec4((core*hot+tint*glow)*detail.z/max(.001,alpha),alpha);
      }
    `,
  })
  const mesh = new T.Mesh(geo, light)
  mesh.name = 'string-resonance'
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  mesh.visible = false
  scene.add(mesh)
  let count = 0

  // 两端可以独立控制亮度，拖尾越靠近起点越暗。四个顶点始终朝向琴面外侧。
  function quad(
    kind: number,
    tint: number,
    x: number,
    y: number,
    z: number,
    a: number,
    u: number,
    v: number,
    w: number,
    b: number,
    dx: number,
    dy: number,
  ) {
    if (count >= capacity || (a <= 0 && b <= 0)) return
    const i = count++ * 4
    vertex.setXYZ(i, x - dx, y - dy, z)
    vertex.setXYZ(i + 1, u - dx, v - dy, w)
    vertex.setXYZ(i + 2, u + dx, v + dy, w)
    vertex.setXYZ(i + 3, x + dx, y + dy, z)
    fx.setXYZ(i, kind, tint, a)
    fx.setXYZ(i + 1, kind, tint, b)
    fx.setXYZ(i + 2, kind, tint, b)
    fx.setXYZ(i + 3, kind, tint, a)
  }
  function stamp(
    kind: number,
    tint: number,
    x: number,
    y: number,
    z: number,
    size: number,
    power: number,
    angle = 0,
  ) {
    const dx = Math.cos(angle) * size,
      dy = Math.sin(angle) * size
    quad(kind, tint, x - dx, y - dy, z, power, x + dx, y + dy, z, power, -dy, dx)
  }
  // 卷起的细丝沿琴面上方的一条空间曲线展开。扫弦时从第一根触弦的弦位起笔，
  // 上下扫反向，曲线两头收细。短音只在指尖上方保留一缕。
  function wisp(
    x: number,
    y: number,
    z: number,
    t: number,
    dir: number,
    sweep: boolean,
    tint: number,
    hand = false,
  ) {
    if (t <= 0 || t >= 0.61) return
    const head = limit(t / (sweep ? 0.24 : 0.42)),
      tail = limit((t - 0.105) / 0.505)
    for (let k = 0; k < (sweep ? 3 : 1); k++) {
      let prevX = x,
        prevY = y,
        prevZ = z,
        a = 0
      for (let i = 0; i <= 26; i++) {
        const u = tail + ((head - tail) * i) / 26
        const w = Math.sin(u * Math.PI)
        const px =
          x +
          w * ((sweep ? 17 : 7) * Math.cos(u * 3 + k * 0.21) + k * 5) +
          u * (hand ? -65 : sweep ? 6 : -4) +
          (hand ? 20 + 15 * t : 0)
        const py = y + dir * u * (hand ? 64 : sweep ? 77 : 37)
        const pz = z + w * (sweep ? 13 : 6)
        const b =
          Math.sin((i * Math.PI) / 26) * Math.min(1, (head - tail) * 2) * (hand ? 0.31 : sweep ? 0.54 : 0.37)
        if (i) quad(beam, tint, prevX, prevY, prevZ, a, px, py, pz, b, -dir * (sweep ? 1.1 : 0.78), 0)
        prevX = px
        prevY = py
        prevZ = pz
        a = b
      }
    }
  }

  function dust(
    x: number,
    y: number,
    z: number,
    t: number,
    tint: number,
    power: number,
    seed: number,
    density: number,
  ) {
    if (t < 0 || t >= 0.78) return
    const rise = 1 - Math.exp(-t * 8)
    const drift = seeds[seed] > 0.5 ? 1 : -1
    stamp(halo, tint, x, y, z, 10 + rise * 10, 0.89 * Math.exp(-5.4 * t) * power)
    if (density >= 16) wisp(x, y, z, t, 1, false, tint)
    // 用乐谱位置固定每个粒子的初速度和寿命。慢放、定位和循环不依赖设备帧率。
    for (let i = 0; i < density; i++) {
      const k = (seed + 5 * i) % 120
      const a = seeds[k],
        b = seeds[k + 1],
        c = seeds[k + 2]
      const time = t - seeds[k + 4] * 0.095
      const life = time / (0.38 + b * 0.33)
      if (life < 0 || life >= 1) continue
      const flight = 1 - Math.exp(-life * 2.34)
      const leaf = i % 8 === 1
      const px = x + drift * (Math.sin(life * 4 + b) * 8 + (a - 0.47) * 38) * flight
      const py = y + flight * (9 + c * 45) - life * life * 9
      const pz = z + flight * (4 + seeds[k + 3] * 14)
      const flicker = 0.55 + 0.45 * Math.sin(c * tau + life * 13)
      const energy = power * smooth(time / 0.065) * (1 - smooth((life - 0.32) / 0.68))
      if (leaf) {
        stamp(
          petal,
          tint,
          px,
          py,
          pz,
          1.4 + c * 1.2,
          energy * (0.63 + 0.34 * flicker),
          a * 5 + time * drift * 4.2,
        )
      } else {
        stamp(glint, tint, px, py, pz, 1.1 + b * 1.95, energy * (0.34 + 1.05 * flicker), 0.23)
      }
    }
  }

  // 只保留上一次拨弦的余光。用相邻手势的谱内时间算年龄，暂停、跳谱、休止都不会留下残影。
  type Burst = {
    string: number
    at: number
    x: number
    y: number
    z: number
    pickX?: number
    tint: number
    power: number
    seed: number
    density: number
    short: boolean
  }
  let last: Moment | undefined
  const bursts = new Map<number, Burst>()
  function begin(m: Moment | undefined, anchor: number) {
    if (!m || m.pose.step.rest || m.pose.step.hold) {
      bursts.clear()
      last = undefined
      return
    }
    if (last && (last.pose !== m.pose || last.seconds > m.seconds)) {
      if (last.next !== m.pose) bursts.clear()
      else
        for (const [s, b] of bursts) {
          b.at -= last.duration
          if (b.at < -0.72 || b.at < -last.duration) bursts.delete(s)
        }
    }
    last = m
    if (stroke(m.pose) && m.pose.plucks.length) {
      const direction = m.pose.step.stroke === 'up' ? 1 : -1
      wisp(
        sweepX,
        stringY(m.pose.plucks[0].string, sweepX) - direction * 6,
        7,
        m.seconds,
        direction,
        true,
        0.3,
      )
      if (m.pose.plucks.length >= 3) wisp(anchor, -direction * 32, 4, m.seconds, direction, true, 0.72, true)
    }
  }
  function pulse(
    s: number,
    points: Float32Array,
    age: number,
    pickX: number | undefined,
    open: boolean,
    harmonic: boolean,
  ) {
    const tint = open || harmonic ? 1 : 0
    if (!last) return
    const { pose, seconds } = last
    const short = !!pose.step.staccato || pose.step.action === 'palm'
    const chordSize = Math.max(1, pose.plucks.length + pose.linkedStrings.length)
    // 琶音逐根点亮。和弦同时发声时分摊亮度和粒子数，留出指号空间。
    const power = 1 / Math.pow(chordSize, 0.35)
    const at = seconds - age
    const old = bursts.get(s)
    if (!old || Math.abs(old.at - at) > 0.001) {
      const x = points[0] - (open ? 6 : 0)
      bursts.set(s, {
        string: s,
        at,
        x,
        y: points[1],
        z: points[2] + 0.85,
        pickX,
        tint,
        power,
        seed: (pose.start * 7 + s * 17) % 100,
        density: Math.ceil(29 / chordSize),
        short,
      })
    }
    if (short) age *= 2.6
    if (age < 0 || age > 0.78) return
    const x = points[0]
    const envelope = power * (1 - smooth(age / 0.57))
    if (envelope > 0) {
      let previousEnergy = 0
      for (let i = 0; i < points.length; i += 3) {
        // 光沿真实振动的弦传播，触弦点和琴桥之间的亮度逐渐收窄。
        const distance = x - points[i]
        const wave = (distance - age * 1250) / 56
        const energy = envelope * (0.18 + 0.65 * Math.exp(-distance / 56) + 0.92 * Math.exp(-wave * wave))
        if (i)
          quad(
            beam,
            tint,
            points[i],
            points[i + 1],
            points[i + 2] + 0.78,
            energy,
            points[i - 3],
            points[i - 2],
            points[i - 1] + 0.78,
            previousEnergy,
            0,
            3.3,
          )
        previousEnergy = energy
      }
    }
  }

  function slide(s: number, from: number, to: number, power: number) {
    const length = Math.abs(to - from)
    if (length < 0.3 || power <= 0) return
    const left = Math.min(from, to),
      right = Math.max(from, to)
    const y = stringY(s, to)
    quad(
      beam,
      0,
      left,
      stringY(s, left),
      2.4,
      power * (left === from ? 0.25 : 1.28),
      right,
      stringY(s, right),
      2.4,
      power * (right === from ? 0.25 : 1.28),
      0,
      4.4,
    )
    stamp(halo, 0, to, y, 3, 13, power * 0.92)
    for (let i = 0; i < Math.min(32, length / 3); i++) {
      const x = from + Math.sign(to - from) * Math.min((i + seeds[i]) * 3, length)
      stamp(
        glint,
        0.1,
        x,
        stringY(s, x) + (seeds[i + 10] - 0.5) * 4,
        2.8,
        2,
        (0.26 + 0.68 * seeds[i + 30]) * power,
      )
    }
  }
  function flush() {
    if (last)
      for (const b of bursts.values()) {
        const age = (last.seconds - b.at) * (b.short ? 2.6 : 1)
        if (age >= 0.78) continue
        const power = b.power * (b.at < 0 ? 1 - smooth(last.seconds / 0.34) : 1)
        if (power <= 0) continue
        dust(b.x, b.y, b.z, age, b.tint, power, b.seed, b.density)
        if (b.pickX !== undefined)
          dust(
            b.pickX,
            stringY(b.string, b.pickX),
            stringZ(b.pickX) + 1,
            age,
            0,
            power,
            b.seed + 3,
            b.density,
          )
      }
    mesh.visible = count > 0
    if (count) {
      geo.setDrawRange(0, count * 6)
      vertex.needsUpdate = fx.needsUpdate = true
    }
    count = 0
  }
  return { begin, pulse, slide, flush }
}
