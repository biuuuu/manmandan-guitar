import { shellInlay, soundboard } from './marquetry.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { fretX, stringY } from './plan.ts'

const V = T.Vector3
// 以琴枕中央为原点，单位毫米。琴头朝右，面板向 +Z，最上方是六弦。
export const saddle = -648
export const neckHalfWidth = (x: number) => 22.6 - x * 0.018
export const stringZ = (x: number) => 1.95 - x * 0.006
const wood = (base: number, light: number, grain: number, length: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(1024, 512)
  let seed = 47
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const field = Float32Array.from({ length: 4096 }, () => rand() - 0.5)
  const noise = (v: number) => {
    const n = Math.floor(v)
    return T.MathUtils.lerp(field[n & 4095], field[(n + 1) & 4095], v - n)
  }
  const a = [base >> 16, (base >> 8) & 255, base & 255],
    b = [light >> 16, (light >> 8) & 255, light & 255]
  for (let x = 0; x < 1024; x++) {
    const sweep = Math.sin(x * 0.012) * 2 + Math.sin(x * 0.034) * 0.4
    for (let y = 0; y < 512; y++) {
      const w = y + sweep + Math.sin(x * 0.005 + y * 0.045) * 3 + noise(x * 0.013 + y * 0.03)
      const f =
        0.47 +
        noise(w * 0.052) * 0.54 +
        noise(w * 0.48) * 0.55 +
        noise(w * 1.8) * 0.36 +
        noise(w * 3.1 + x * 0.013) * 0.33 +
        (rand() - 0.5) * 0.25
      const off = (y * 1024 + x) * 4
      for (let k = 0; k < 3; k++) img.data[off + k] = a[k] + (b[k] - a[k]) * f
      img.data[off + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.repeat.set(1 / length, 1 / grain)
  map.anisotropy = 4
  return new T.MeshStandardMaterial({ map, roughness: 0.47 })
}

export const inlayFrets = [3, 5, 7, 9, 12, 15, 17, 19]

export function instrument(root: T.Group, capo: number) {
  const paint = (color: number, metalness = 0, roughness = 0.46) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const spruce = wood(0x362724, 0xdfb389, 385, 510),
    rose = wood(0x160e14, 0x552c20, 115, 385),
    ebony = wood(0x0a0712, 0x2b151a, 118, 390)
  const ivory = paint(0xffe8bf),
    dark = paint(0x06030b),
    gold = paint(0xd3994d, 0.78, 0.32),
    steel = paint(0xede4d5, 0.74, 0.24),
    pearl = paint(0xfff0cb, 0.35, 0.23)
  const fretMetal = paint(0xeac27e, 0.8, 0.29)
  fretMetal.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float crest=1.-smoothstep(.03,.36,abs(normal.x+.17));
      outgoingLight=outgoingLight*.79+vec3(.19,.15,.067)+vec3(.49,.44,.32)*crest;
      #include <opaque_fragment>
    `,
    )
  }
  const binding = paint(0xd7b276, 0.48, 0.28)
  const shellMark = shellInlay()
  ebony.roughness = 0.78
  ebony.envMapIntensity = 0.08
  function part(geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0, group = root) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.receiveShadow = true
    m.castShadow = true
    group.add(m)
    return m
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    mat: T.Material,
    group = root,
  ) {
    return part(new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z, group)
  }
  function rod(a: T.Vector3, b: T.Vector3, r: number, mat: T.Material, group = root) {
    const delta = b.clone().sub(a)
    const m = part(new T.CylinderGeometry(r, r, delta.length(), 12), mat, 0, 0, 0, group)
    m.position.lerpVectors(a, b, 0.5)
    m.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.normalize())
    return m
  }
  function disk(x: number, y: number, z: number, r: number, h: number, mat: T.Material, group = root) {
    const m = part(new T.CylinderGeometry(r, r, h, 32), mat, x, y, z, group)
    m.rotation.x = Math.PI / 2
    return m
  }
  function shell(shape: T.Shape, z: number, depth: number, mat: T.Material, bevel = 0.5, group = root) {
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 18,
    })
    return part(geo, mat, 0, 0, z, group)
  }
  const oval = new T.Shape()
  oval.moveTo(-358, 0)
  for (const s of [1, -1]) {
    if (s === 1) {
      oval.bezierCurveTo(-358, 133, -465, 174, -540, 132)
      oval.bezierCurveTo(-635, 80, -636, 193, -742, 193)
      oval.bezierCurveTo(-844, 193, -859, 70, -859, 0)
    } else {
      oval.bezierCurveTo(-859, -70, -844, -193, -742, -193)
      oval.bezierCurveTo(-636, -193, -635, -80, -540, -132)
      oval.bezierCurveTo(-465, -174, -358, -133, -358, 0)
    }
  }
  const hole = new T.Path()
  hole.absarc(-526, 0, 48, 0, Math.PI * 2, true)
  const face = oval.clone()
  face.holes.push(hole)
  // 侧板、背板与音孔分开，斜视时可以看到箱体内腔。
  const wall = oval.clone()
  const cavity = new T.Path()
  const contour = oval
    .getPoints(40)
    .map((v) => v.clone().sub(new T.Vector2(-610, 0)).multiplyScalar(0.975).add(new T.Vector2(-610, 0)))
  cavity.setFromPoints(contour.reverse())
  wall.holes.push(cavity)
  shell(wall, -109, 96, rose, 1)
  shell(oval, -112, 3, rose, 1.5)
  shell(face, -12, 4, soundboard(spruce), 0.6)
  spruce.dispose()
  const edge = oval.getPoints(44)
  for (const [z, r, m, scale] of [
    [-9, 2, binding, 1],
    [-7.4, 0.66, binding, 0.974],
    [-12, 0.9, dark, 1],
    [-108, 1.6, binding, 1],
  ] as const) {
    part(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(
          edge.slice(0, -1).map((p) => new V((p.x + 610) * scale - 610, p.y * scale, z)),
          true,
        ),
        220,
        r,
        6,
        true,
      ),
      m,
    )
  }
  disk(-526, 0, -107, 63, 1, dark)
  for (const [inner, width, material] of [
    [48, 1.4, dark],
    [49.4, 0.8, gold],
    [50.2, 0.9, dark],
  ] as const)
    part(new T.RingGeometry(inner, inner + width, 140), material, -526, 0, -7.26)
  // 琴桥两端的翼板收薄，避免直棱方块在近景里显得悬空。
  const bridge = new T.Shape()
  bridge.moveTo(-637, 78)
  bridge.lineTo(-637, -78)
  bridge.quadraticCurveTo(-646, -83, -663, -76)
  bridge.bezierCurveTo(-660, -47, -679, -35, -679, 0)
  bridge.bezierCurveTo(-679, 35, -660, 47, -663, 76)
  bridge.quadraticCurveTo(-646, 83, -637, 78)
  shell(bridge, -6.5, 7, ebony, 1)
  box(-648, 0, 2.7, 3.6, 73, 5.4, 0.9, ivory).rotation.z = 0.045
  for (const s of [1, -1]) disk(-660, 62 * s, 1.8, 3.2, 1, pearl)
  // 品距遵循十二平均律，指板从琴枕向琴桥逐渐变宽。
  const width = neckHalfWidth
  function taper(x1: number, x2: number, z: number, depth: number, mat: T.Material, bevel: number) {
    const shape = new T.Shape([
      new T.Vector2(x1, width(x1)),
      new T.Vector2(x2, width(x2)),
      new T.Vector2(x2, -width(x2)),
      new T.Vector2(x1, -width(x1)),
    ])
    return shell(shape, z, depth, mat, bevel)
  }
  taper(-422, 0, -7, 6.7, ebony, 0.3)
  // 半椭圆琴颈，拇指支撑位置沿着背弧变化。
  const cross = new T.Shape()
  cross.moveTo(-22, 0)
  cross.bezierCurveTo(-22, -22, 22, -22, 22, 0)
  cross.closePath()
  const neck = shell(cross, 0, 364, rose, 0.6)
  const pos = neck.geometry.attributes.position
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j),
      y = pos.getY(j),
      z = pos.getZ(j)
    pos.setXYZ(j, -z, (x * width(-z)) / 22, -7 + y)
  }
  neck.geometry.computeVertexNormals()
  neck.material.side = T.DoubleSide
  box(-370, 0, -40, 58, 50, 75, 17, rose)
  for (const s of [1, -1]) {
    rod(new V(0, width(0) * s, -3), new V(-422, width(-422) * s, -3), 0.69, binding)
    rod(new V(0, width(0) * s, -0.35), new V(-422, width(-422) * s, -0.35), 0.44, rose)
  }
  for (let n = 1; n <= 20; n++) {
    const x = fretX(n),
      mid = (x + fretX(n - 1)) / 2
    rod(new V(x, -width(x) + 0.5, 0.25), new V(x, width(x) - 0.5, 0.25), 1.02, fretMetal)
    if (inlayFrets.includes(n)) {
      for (const y of n === 12 ? [-9, 9] : [0]) {
        part(new T.CircleGeometry(3.05, 44), shellMark, mid, y, 0.035)
      }
      rod(new V(mid, width(mid) - 0.2, -3.7), new V(mid, width(mid) + 1.1, -3.7), 1.25, pearl)
    }
  }
  box(1.5, 0, -2.7, 5, 46, 9, 1, ivory)
  const head = new T.Group()
  root.add(head)
  head.rotation.y = 0.19
  head.position.z = -0.6
  const crown = new T.Shape()
  crown.moveTo(0, 22)
  crown.bezierCurveTo(31, 22, 25, 37, 45, 37)
  crown.lineTo(159, 33)
  crown.bezierCurveTo(181, 31, 164, 15, 176, 0)
  crown.bezierCurveTo(164, -15, 181, -31, 159, -33)
  crown.lineTo(45, -37)
  crown.bezierCurveTo(25, -37, 31, -22, 0, -22)
  crown.closePath()
  shell(crown, -16, 13, rose, 1, head)
  shell(crown, -2.8, 1.4, ivory, 0.3, head)
  shell(crown, -1.4, 1.1, ebony, 0.35, head)
  for (const side of [1, -1]) {
    for (let k = 0; k < 3; k++) {
      const x = 46 + 40 * k,
        y = side * (23 - k)
      disk(x, y, 1, 7, 2, steel, head)
      disk(x, y, 5, 3.7, 9, gold, head)
      disk(x, y, 10, 4.3, 1.8, steel, head)
      disk(x, y, -20, 9, 9, steel, head)
      rod(new V(x, y, -20), new V(x, side * 44, -20), 2.7, steel, head)
      box(x, 49 * side, -20, 21, 11, 12, 4, gold, head)
      const s = side === 1 ? 6 - k : 1 + k
      head.updateMatrixWorld(true)
      const pin = new V(x, y - side * 3, 6.5).applyMatrix4(head.matrixWorld)
      rod(new V(2, stringY(s, 0), 2.2), pin, s * 0.075 + 0.23, s > 3 ? gold : steel)
    }
  }
  part(new T.CircleGeometry(12.5, 48), shellMark, 92, 0, 0.19, head)
  for (const side of [-1, 1]) {
    const x = 92 + side * 18
    box(x, 0, 0.25, 5, 5, 0.32, 0.3, pearl, head).rotation.z = Math.PI / 4
    box(x + side * 7, 0, 0.26, 2.5, 2.5, 0.32, 0.3, gold, head).rotation.z = Math.PI / 4
  }
  const capoClip = new T.Group()
  root.add(capoClip)
  capoClip.visible = !!capo
  capoClip.position.x = capo ? fretX(capo) + 6 : 0
  box(0, 0, 4.5, 10, 59, 6, 2, dark, capoClip)
  box(0, 0, 9, 10, 62, 6, 1.6, fretMetal, capoClip)
  box(0, 0, 12, 6.4, 58, 1, 1, dark, capoClip)
  box(0, 30, -9, 11, 7, 43, 3, gold, capoClip)
  box(0, 7, -29, 12, 50, 7, 3, dark, capoClip)
  for (const side of [1, -1]) disk(0, 27 * side, 12.6, 1.35, 0.5, binding, capoClip)
  const wires = Array.from({ length: 6 }, (_, i) => {
    const s = i + 1
    const metal = s > 3 ? gold : steel
    const y = stringY(s, saddle)
    disk(-664, y, 2, 3.4, 2, ivory)
    disk(-664, y, 3.15, 1.3, 0.5, dark)
    rod(new V(-664, y, 2), new V(saddle, y, stringZ(saddle)), 0.48, metal)
    const gauge = [0.215, 0.249, 0.296, 0.445, 0.535, 0.63][i]
    // 缠丝沿琴弦自己的轴向采样，远景平滑淡出，避免细密的纹理随旋转闪烁。
    const material = metal.clone()
    material.color.setHex(s > 3 ? 0xd5a469 : 0xc4c5ce)
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying float wireX;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwireX=position.x;')
      shader.fragmentShader =
        'varying float wireX;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float thread=wireX*2.3;
        float grain=.5+.5*cos(thread*6.283185);
        float visibility=1.-smoothstep(.22,.65,fwidth(thread));
        outgoingLight*=1.-${s > 3 ? '.44' : '.06'}*visibility*grain;
        #include <opaque_fragment>
      `,
        )
    }
    material.customProgramCacheKey = () => (s > 3 ? 'wound' : 'plain')
    const count = 84
    const geo = new T.CylinderGeometry(gauge, gauge, 1, 7, count, true)
    const points = geo.attributes.position
    const origins = new Float32Array(points.array)
    const normals = geo.attributes.normal
    for (let j = 0; j < normals.count; j++)
      normals.setXYZ(j, 0, origins[j * 3] / gauge, origins[j * 3 + 2] / gauge)
    material.side = T.DoubleSide
    const tube = part(geo, material)
    tube.frustumCulled = false
    return (
      stop: number,
      displacement: number,
      amplitude: number,
      accent: boolean,
      phase: number,
      soft: boolean,
    ) => {
      material.emissive.setHex(accent ? 0xf3982e : s > 3 ? 0x8e6142 : 0x727c8a)
      const z = stop === 0 ? stringZ(0) : soft ? stringZ(stop) : 1.48
      for (let k = 0; k <= count; k++) {
        // 把一个采样点精确落在触弦处，发声段两端的位移必须为零。
        const f = k <= 24 ? k / 24 : (k - 24) / (count - 24)
        const x = k <= 24 ? stop * f : stop + (saddle - stop) * f
        const vibrate = k <= 24 ? 0 : amplitude * Math.sin(Math.PI * f) * Math.sin(phase + f * 5)
        const y = stringY(s, x) + displacement * (k <= 24 ? f : 1 - f) + vibrate
        const h = k <= 24 ? T.MathUtils.lerp(stringZ(0), z, f) : T.MathUtils.lerp(z, stringZ(saddle), f)
        for (let j = 0; j < 8; j++) {
          const id = k * 8 + j
          points.setXYZ(id, x, y + origins[id * 3], h + origins[id * 3 + 2])
        }
      }
      points.needsUpdate = true
    }
  })
  return wires
}
