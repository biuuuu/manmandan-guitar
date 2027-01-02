import { handMaterial } from './handMaterial.ts'
import * as T from 'three'

export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export type Joint = T.Vector3
export interface Rig {
  origin: Joint
  along: Joint
  lateral: Joint
  digits: Joint[][]
}
const front = v(0, 0, 1)
// 指根到指尖的三段骨长，左右手共用，单位为毫米。
const lengths = [
  [34, 25, 20],
  [39, 23, 16],
  [43, 26, 17],
  [40, 24, 16],
  [33, 19, 14],
]

// 三节指骨。固定指腹接触点与末节方向，再求指根和末节之间的指间关节，
// 取朝手背弯曲的解，避免指尖换弦时整根手指反向折叠。
export function solveFinger(base: Joint, end: Joint, distal: Joint, finger: number, pole = front) {
  const [first, middle, last] = lengths[finger]
  const dip = end.clone().addScaledVector(distal.clone().normalize(), -last)
  const axis = dip.clone().sub(base)
  const distance = Math.max(0.001, axis.length())
  axis.normalize()
  const radius = Math.max(0, (first * first - middle * middle + distance * distance) / (2 * distance))
  const normal = pole.clone().addScaledVector(axis, -axis.dot(pole)).normalize()
  const pip = base
    .clone()
    .addScaledVector(axis, Math.min(distance, radius))
    .addScaledVector(normal, Math.sqrt(Math.max(4, first * first - radius * radius)))
  return [base, pip, dip, end]
}

// 右手以同一弯曲平面串起三段指骨。末节随中节一起弯，避免收指时末节单独翻转。
export function pickingFinger(base: Joint, tip: Joint, finger: number) {
  const [a, b, c] = lengths[finger]
  const axis = tip.clone().sub(base)
  const distanceSq = axis.lengthSq()
  axis.normalize()
  const outside = v(0, axis.z, -axis.y).normalize()
  // 用三段骨长和指根到目标的距离反求弯曲量。指节角度有上限，越界时保留自然手形。
  const ratio = 0.6
  let low = 0,
    high = 1.88
  for (let step = 0; step < 14; step++) {
    const angle = (low + high) / 2
    const reachSq =
      a * a +
      b * b +
      c * c +
      2 * (a * b * Math.cos(angle) + b * c * Math.cos(angle * ratio) + a * c * Math.cos(angle * (1 + ratio)))
    if (reachSq > distanceSq) low = angle
    else high = angle
  }
  const bend = (low + high) / 2
  const curl = bend * (1 + ratio)
  const tilt = Math.atan2(
    b * Math.sin(bend) + c * Math.sin(curl),
    a + b * Math.cos(bend) + c * Math.cos(curl),
  )
  const next = (p: Joint, length: number, angle: number) =>
    p
      .clone()
      .addScaledVector(axis, length * Math.cos(angle))
      .addScaledVector(outside, length * Math.sin(angle))
  const pip = next(base, a, tilt)
  const dip = next(pip, b, tilt - bend)
  // 标注与骨架持有同一个指尖坐标，触及活动范围上限时也能跟紧指腹。
  tip.copy(next(dip, c, tilt - curl))
  return [base, pip, dip, tip]
}

// 小指不承担拨弦。由掌骨往外逐节旋转，随无名指轻收，压低掌根时多留出离弦空间。
export function restingPinky(base: Joint, lateral: Joint, ring: Joint[]) {
  base.z -= 3
  const follow = T.MathUtils.smoothstep(ring[3].y - ring[0].y, -47, -26)
  const pitch = -0.24 - 0.48 * T.MathUtils.smoothstep(46 - base.z, 0, 22)
  const middle = pitch + 1.45 + 0.15 * follow
  const yaw = 0.12 + (Math.atan2(lateral.y, lateral.x) - 0.47) * 0.45
  const forward = v(Math.sin(yaw), -Math.cos(yaw), 0)
  const joints = [base]
  for (const [i, angle] of [pitch, middle, middle + 0.73 + 0.08 * follow].entries()) {
    const length = lengths[4][i]
    joints.push(
      joints[i]
        .clone()
        .addScaledVector(forward, length * Math.cos(angle))
        .addScaledVector(front, -length * Math.sin(angle)),
    )
  }
  return joints
}

type Ring = [Joint, Joint, Joint, number, number, number?]
// 每个截面共享上一圈的顶点，在指节和掌根连续变形。重复使用缓冲区，不逐帧创建几何体。
function loft(group: T.Group, mat: T.ShaderMaterial, rows: number, sides: number, depth: T.Material) {
  const g = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(rows * sides * 3), 3).setUsage(T.DynamicDrawUsage)
  const profile = new T.BufferAttribute(new Float32Array(rows * sides * 3), 3).setUsage(T.DynamicDrawUsage)
  const indices: number[] = []
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides)
      indices.push(a, b, a + sides, b, b + sides, a + sides)
    }
  g.setIndex(indices)
  g.setAttribute('position', xyz)
  g.setAttribute('profile', profile)
  for (const material of [depth, mat]) {
    const mesh = new T.Mesh(g, material)
    mesh.renderOrder = material === depth ? 2 : 3
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return (rings: Ring[], dorsal = 0) => {
    rings.forEach(([center, x, z, w, h, visibility = 1], i) => {
      for (let j = 0; j < sides; j++) {
        const a = (2 * Math.PI * j) / sides,
          k = i * sides + j
        const u = Math.cos(a) * w
        // 掌背在四根掌骨上有浅浅的起伏，靠腕部逐渐消失。
        const tendon = sides === 48 ? Math.cos(u * 0.34) * Math.max(0, Math.min(1, (i - 24) / 18)) * 0.85 : 0
        // 大鱼际只在左掌朝向观众的一侧隆起，指节与掌纹靠顶点色过渡。
        const palmSide = sides === 48 && z.z < 0 && Math.sin(a) < 0
        const thenar = palmSide ? Math.exp(-((u - 18) ** 2 / 180 + (i - 33) ** 2 / 49)) * 6 : 0
        const y = Math.sin(a) * (h + tendon + thenar)
        xyz.setXYZ(
          k,
          center.x + x.x * u + z.x * y,
          center.y + x.y * u + z.y * y,
          center.z + x.z * u + z.z * y,
        )
        profile.setXYZ(k, dorsal ? i - 8 : -12, Math.sin(a) * dorsal, visibility)
      }
    })
    xyz.needsUpdate = true
    profile.needsUpdate = true
    g.computeVertexNormals()
  }
}

export function handSurface(root: T.Object3D) {
  const skin = handMaterial()
  // 先写最近表层的深度，半透明时不会透出手掌背后的指节或重叠的关节截面。
  const depth = new T.MeshBasicMaterial({
    colorWrite: false,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: true,
  })
  depth.forceSinglePass = true
  const group = new T.Group()
  root.add(group)
  const palm = loft(group, skin, 52, 48, depth)
  const digits = Array.from({ length: 5 }, () => loft(group, skin, 37, 32, depth))
  return (rig: Rig, opacity: number) => {
    group.visible = opacity > 0.02
    if (!group.visible) return
    skin.uniforms.density.value = opacity
    const { origin, along, lateral } = rig
    // 掌心从腕部逐渐展开，拇指一侧保留鱼际厚度，掌指连接处向手背隆起。
    const body = [
      [-1100, 54, 45, 100, -80],
      [-485, 51, 44, 44, -77],
      [-310, 44, 36, 22, -64],
      [-206, 35, 26, 8, -53],
      [-137, 29, 21, 1, -35],
      [-110, 27, 18, 0, -29],
      [-86, 25, 16, -1, -22],
      [-72, 24, 15, -2, -16],
      [-64, 25, 15, -2, -14],
      [-57, 28, 16, -1, -11],
      [-47, 33, 17, 1, -8],
      [-37, 37, 17, 2, -6],
      [-24, 38, 16, 2, -3],
      [-14, 38, 14, 1, -1],
      [-7, 37, 13, 0, 0],
      [0, 36, 12, 0, 2.5],
      [8, 32, 9, 1, 4],
      [14, 0.1, 0.1, 1, 5],
    ]
    const wristNormal = v().crossVectors(lateral, along).normalize()
    const sign = wristNormal.dot(front) > 0 ? 1 : -1
    const contour = new T.CatmullRomCurve3(body.map(([o, w, h]) => v(o, w, h)))
    const centerline = new T.CatmullRomCurve3(
      body.map(([offset, , , drift, z]) =>
        origin
          .clone()
          .addScaledVector(along, offset)
          .addScaledVector(lateral, drift)
          .addScaledVector(front, sign < 0 ? -z * 0.45 : z),
      ),
    )
    palm(
      Array.from({ length: 52 }, (_, i) => {
        const { x: offset, y: w, z: h } = contour.getPoint(i / 51)
        return [
          centerline.getPoint(i / 51),
          lateral,
          wristNormal.clone().multiplyScalar(-1),
          w,
          h,
          0.54 * T.MathUtils.smoothstep(offset, -160, 15),
        ] as Ring
      }),
    )
    rig.digits.forEach((points, index) => {
      const radius = [8.85, 7.14, 7.28, 6.91, 6.12][index]
      // 把指根埋进掌骨，连接处随掌指关节一起弯曲，避免露出空心截面。
      const buried = points[0]
        .clone()
        .lerp(origin, index ? 0.17 : 0.62)
        .addScaledVector(along, index ? -33 : -15)
      if (index) buried.z = origin.z - 7
      // 在骨点两侧取样并平滑转角，关节弯曲时指背过渡连续，末节仍通过真实接触点。
      const joints = [buried, ...points]
      function center(u: number) {
        const j = Math.max(0, Math.min(3, Math.floor(u)))
        return joints[j].clone().lerp(joints[j + 1], u - j)
      }
      function skinAxis(u: number) {
        const i = Math.round(u)
        if (i === 0 || i === 4) return center(u)
        const r = i === 2 ? 0.49 : 0.39
        const f = (u - i + r) / (2 * r)
        if (f <= 0 || f >= 1) return center(u)
        return center(i - r)
          .lerp(joints[i], f)
          .lerp(joints[i].clone().lerp(center(i + r), f), f)
      }
      let across = lateral.clone()
      const rings: Ring[] = []
      // 由掌指关节起沿骨架平行传递截面方向；关节略宽，指腹饱满，指尖圆滑收束。
      const sizes = [
        1.19, 1.17, 1.12, 1.07, 1.04, 1.02, 1.01, 1.025, 1.046, 1.02, 0.963, 0.931, 0.915, 0.912, 0.915,
        0.935, 0.947, 0.927, 0.866, 0.842, 0.839, 0.834, 0.827, 0.805, 0.755,
      ]
      for (let i = -8; i <= 24; i++) {
        const t = (i + 8) / 8,
          c = skinAxis(t),
          d = skinAxis(t + 0.01)
            .sub(skinAxis(t - 0.01))
            .normalize()
        across = across.clone().addScaledVector(d, -across.dot(d)).normalize()
        if (across.lengthSq() < 0.01) across = v().crossVectors(d, front).normalize()
        const side = v().crossVectors(d, across).normalize()
        const r = radius * (i < 0 ? [0.05, 0.47, 0.8, 1.02, 1.12, 1.17, 1.17, 1.14][i + 8] : sizes[i])
        rings.push([
          c,
          across,
          side,
          r,
          r * (i < 9 ? 1.02 : 1.05),
          0.52 + 0.48 * T.MathUtils.smoothstep(i, 0, 19),
        ])
      }
      const tip = points[3],
        axis = points[3].clone().sub(points[2]).normalize(),
        side = rings[32][2]
      for (let i = 1; i < 5; i++) {
        const a = (i * Math.PI) / 8,
          scale = Math.max(0.015, Math.cos(a)) * 0.76 * radius
        rings.push([
          tip.clone().addScaledVector(axis, 0.79 * radius * Math.sin(a)),
          across,
          side,
          scale,
          scale,
          1,
        ])
      }
      digits[index](rings, index === 0 ? (side.z < 0 ? -1 : 1) : -sign)
    })
  }
}
