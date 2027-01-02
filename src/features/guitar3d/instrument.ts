import { makeEbonyTexture, shellInlay, soundboard, tortoise } from './marquetry.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { fretX, stringY } from './plan.ts'

export type WoodTextures = { spruceUrl?: string; rosewoodUrl?: string }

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
      const f = T.MathUtils.clamp(
        0.5 +
          noise(w * 0.052) * 0.42 +
          noise(w * 0.48) * 0.34 +
          noise(w * 1.8) * 0.18 +
          noise(w * 3.1 + x * 0.013) * 0.14 +
          (rand() - 0.5) * 0.1,
        0,
        1,
      )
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
  return new T.MeshStandardMaterial({ map, roughness: 0.42 })
}

export const inlayFrets = [3, 5, 7, 9, 12, 15, 17, 19]

// 面向琴面时，1 弦在下侧（负 Y）。圆缺角从下腰向内回卷，给高把位的掌缘留出空间。
function bodyOutline() {
  const body = new T.Shape()
  body.moveTo(-358, 0)
  body.bezierCurveTo(-358, 121, -453, 169, -539, 130)
  body.bezierCurveTo(-624, 91, -633, 193, -737, 193)
  body.bezierCurveTo(-824, 193, -859, 103, -859, 0)
  body.bezierCurveTo(-859, -103, -824, -193, -737, -193)
  body.bezierCurveTo(-633, -193, -624, -91, -539, -130)
  body.bezierCurveTo(-457, -168, -365, -134, -365, -105)
  body.bezierCurveTo(-365, -89, -421, -98, -421, -64)
  body.bezierCurveTo(-421, -41, -395, -32, -370, -28)
  body.quadraticCurveTo(-358, -26, -358, -14)
  body.closePath()
  return body
}

// 缺角有反向曲率，不能用整体缩放来生成内壁。按轮廓切线的左法线等距内收。
export function bodyRim() {
  const body = bodyOutline()
  const edge = body.getPoints(28).slice(0, -1)
  const inner = edge.map((point, i) => {
    const next = edge[(i + 1) % edge.length],
      prev = edge[(i + edge.length - 1) % edge.length]
    const normal = new T.Vector2(prev.y - next.y, next.x - prev.x).setLength(4)
    return point.clone().add(normal)
  })
  return { body, edge, inner }
}

// 用沿琴腰的累计弧长展开侧板木纹。即使在缺角最深处，纹理也不会转向或被压扁。
function sidePanel(edge: T.Vector2[]) {
  const n = edge.length
  const panel = new T.PlaneGeometry(1, 1, n, 1)
  const { position, uv } = panel.attributes
  let length = 0
  for (let i = 0; i <= n; i++) {
    const p = edge[i % n]
    if (i) length += p.distanceTo(edge[i - 1])
    for (let row = 0; row < 2; row++) {
      const j = i + row * (n + 1)
      position.setXYZ(j, p.x, p.y, row ? -109 : -12)
      uv.setXY(j, length, row ? 0 : 97)
    }
  }
  panel.computeVertexNormals()
  return panel
}
export const boardEnd = fretX(20) - 9

export function instrument(root: T.Group, capo: number, textures?: WoodTextures, onReady?: () => void) {
  const paint = (color: number, metalness = 0, roughness = 0.46) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  // 熟化蜂蜜原木面板配深玫瑰木侧背与乌木指板；包边统一用温润木色，避免琴柄两侧出现刺眼白边。
  const rose = wood(0x2d1711, 0x5c3222, 130, 420),
    ebony = wood(0x0c090a, 0x221a18, 78, 280)
  rose.roughness = 0.36
  rose.envMapIntensity = 0.65
  const bone = paint(0xd3be9d, 0, 0.38),
    neckBind = paint(0x6e4b31, 0.06, 0.4),
    bodyBind = paint(0x8e6440, 0.08, 0.36),
    dark = paint(0x16100e, 0, 0.42),
    gold = paint(0xcfa156, 0.84, 0.26),
    steel = paint(0xe5dfd4, 0.84, 0.2),
    pearl = paint(0xe3d8c4, 0.2, 0.24)
  gold.envMapIntensity = 1.4
  steel.envMapIntensity = 1.6
  const fretMetal = paint(0xdfd7ca, 0.88, 0.22)
  fretMetal.envMapIntensity = 1.5
  fretMetal.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float crest=1.-smoothstep(.04,.32,abs(normal.x+.15));
      outgoingLight=outgoingLight*.92+vec3(.18,.16,.14)*crest;
      #include <opaque_fragment>
    `,
    )
  }
  const binding = paint(0xb58d60, 0.16, 0.34)
  const leaves = shellInlay('leaves')
  const flower = shellInlay('flower')
  ebony.roughness = 0.52
  ebony.envMapIntensity = 0.28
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
      curveSegments: 28,
    })
    return part(geo, mat, 0, 0, z, group)
  }
  const { body, edge, inner } = bodyRim()
  const hole = new T.Path()
  hole.absarc(-526, 0, 48, 0, Math.PI * 2, true)
  const face = body.clone()
  face.holes.push(hole)
  // 侧板、背板与音孔分开，斜视时可以看到箱体内腔。
  part(sidePanel(edge), rose)
  const inside = new T.MeshBasicMaterial({ map: rose.map, color: 0x7c5340 })
  part(sidePanel(inner.reverse()), inside)
  shell(body, -112, 3, rose, 0.94)
  for (const y of [-1.5, 1.5]) rod(new V(-856, y, -112.9), new V(-359, y, -112.9), 0.45, binding)
  const board = soundboard(edge)
  shell(face, -12, 4, board.material, 0.6)
  // 异步载入实拍木纹并派生粗糙度/凹凸/乌木贴图；卸载时不再回写已销毁材质。
  let disposed = false
  const loadImage = (url: string, apply: (img: HTMLImageElement) => void) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (disposed) return
      apply(img)
      onReady?.()
    }
    img.src = url
  }
  if (textures?.spruceUrl) loadImage(textures.spruceUrl, (img) => board.applyImage(img))
  if (textures?.rosewoodUrl)
    loadImage(textures.rosewoodUrl, (img) => {
      const oldRose = rose.map
      const roseMap = new T.Texture(img)
      roseMap.wrapS = roseMap.wrapT = T.MirroredRepeatWrapping
      roseMap.colorSpace = T.SRGBColorSpace
      roseMap.repeat.set(1 / 420, 1 / 130)
      roseMap.anisotropy = 8
      roseMap.needsUpdate = true
      rose.map = roseMap
      rose.color.setHex(0xd6b7a4)
      rose.needsUpdate = true
      inside.map = roseMap
      inside.color.setHex(0x6e4736)
      inside.needsUpdate = true
      oldRose?.dispose()

      const oldEbony = ebony.map
      ebony.map = makeEbonyTexture(img)
      ebony.needsUpdate = true
      oldEbony?.dispose()
    })
  // 三块板和两道包边共用同一条样条曲线，统一用温润木色包边衔接侧板与面板。
  for (const [z, r, m] of [
    [-9.3, 1.45, bodyBind],
    [-11.3, 0.48, dark],
    [-12.2, 0.4, binding],
    [-109.8, 1.4, bodyBind],
    [-107.5, 0.38, binding],
  ] as const) {
    const line = new T.CatmullRomCurve3(
      edge.map((p) => new V(p.x, p.y, z)),
      true,
    )
    part(new T.TubeGeometry(line, 380, r, 8, true), m)
  }
  // 透过音孔看见的是暗处的背板和中缝。覆盖整个内腔，斜视时不会露出圆片的边界。
  part(new T.ShapeGeometry(body, 28), inside, 0, 0, -107.9)
  box(-610, 0, -106, 458, 11, 2, 0.8, new T.MeshBasicMaterial({ color: 0x28130b }))
  // 护板内缘沿音孔半径切出，避免覆盖琴面上的贝母圈。
  const guard = new T.Shape()
  guard.moveTo(-586, -32)
  guard.bezierCurveTo(-597, -11, -628, -26, -624, -59)
  guard.bezierCurveTo(-616, -119, -511, -111, -466, -59)
  guard.quadraticCurveTo(-444, -34, -473, -42.6)
  guard.absarc(-526, 0, 68, -0.677, -Math.PI + 0.49, true)
  guard.closePath()
  shell(guard, -7.27, 0.55, tortoise(), 0.16)

  for (const [inner, width, material] of [
    [48, 1.4, dark],
    [49.4, 0.8, gold],
    [50.2, 0.9, dark],
  ] as const)
    part(new T.RingGeometry(inner, inner + width, 140), material, -526, 0, -7.26)
  // 琴桥两端的翼板收薄，避免直棱方块在近景里显得悬空。
  const bridge = new T.Shape()
  bridge.moveTo(-637, 78)
  for (let y = 74; y >= -78; y -= 4) bridge.lineTo(-637, y)
  bridge.quadraticCurveTo(-646, -83, -663, -76)
  bridge.bezierCurveTo(-660, -47, -679, -35, -679, 0)
  bridge.bezierCurveTo(-679, 35, -660, 47, -663, 76)
  bridge.quadraticCurveTo(-646, 83, -637, 78)
  const wings = shell(bridge, -6.55, 7, ebony, 1)
  const top = wings.geometry.attributes.position
  for (let i = 0; i < top.count; i++) {
    const taper = T.MathUtils.smoothstep(Math.abs(top.getY(i)), 35, 78)
    top.setZ(i, top.getZ(i) * (1 - 0.53 * taper))
  }
  wings.geometry.computeVertexNormals()
  box(-648, 0, 2.7, 3.6, 73, 5.4, 0.9, bone).rotation.z = 0.045

  // 品距遵循十二平均律，指板从琴枕向琴桥逐渐变宽。
  const width = neckHalfWidth
  // 两个角顺着音孔外圈收起，指板尾端仍完整托住最后一根品丝。
  function fingerboard() {
    const shape = new T.Shape()
    const end = boardEnd - 5
    shape.moveTo(0, width(0))
    shape.lineTo(boardEnd, width(boardEnd))
    shape.quadraticCurveTo(end, width(end), end, width(end) - 4)
    shape.quadraticCurveTo(end + 8, 0, end, -width(end) + 4)
    shape.quadraticCurveTo(end, -width(end), boardEnd, -width(boardEnd))
    shape.lineTo(0, -width(0))
    shape.closePath()
    shell(shape, -7, 6.7, ebony, 0.3)
    // 采用细窄的深木色包边自然过渡指板与琴颈，消除两侧生硬的亮白边条。
    const trim = shape
      .getPoints(12)
      .slice(0, -1)
      .map((p) => new V(p.x, p.y, -0.94))
    part(new T.TubeGeometry(new T.CatmullRomCurve3(trim), 210, 0.58, 8, false), neckBind)
  }
  fingerboard()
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
    neck.geometry.attributes.uv.setXY(j, -z, x)
  }
  neck.geometry.computeVertexNormals()
  neck.material.side = T.DoubleSide
  // 琴跟顺琴颈背弧收向背板，在高把位下方让出虎口的空间。
  const heel = new T.PlaneGeometry(1, 1, 32, 24)
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const reach = 17 + 35 * (1 - t) ** 5
    const radius = 14 + 14 * (1 - t) ** 2
    for (let j = 0; j <= 32; j++) {
      const a = (j / 32 - 0.5) * Math.PI
      const k = i * 33 + j
      heel.attributes.position.setXYZ(k, -363 + reach * Math.cos(a), radius * Math.sin(a), -10 - 93 * t)
      heel.attributes.uv.setXY(k, 93 * t, radius * a)
    }
  }
  heel.computeVertexNormals()
  part(heel, rose)
  disk(-363, 0, -103, 15, 1.8, bodyBind).scale.x = 1.18
  for (const s of [1, -1]) {
    rod(new V(0, width(0) * s, -3), new V(boardEnd, width(boardEnd) * s, -3), 0.45, neckBind)
  }
  for (let n = 1; n <= 20; n++) {
    const x = fretX(n),
      mid = (x + fretX(n - 1)) / 2
    rod(new V(x, -width(x) + 0.86, 0.22), new V(x, width(x) - 0.86, 0.22), 1, fretMetal)
    if (inlayFrets.includes(n)) {
      // 12 品正面和侧面都用双品记，从琴手视角也能认出八度位置。
      const octave = n === 12
      for (const side of octave ? [-1, 1] : [0]) {
        const y = (side * (stringY(5, mid) + stringY(4, mid))) / 2
        part(new T.PlaneGeometry(10, octave ? 10 : 14), octave ? flower : leaves, mid, y, 0.05).castShadow =
          false
        const x = mid + side * 3.5
        rod(new V(x, width(x) - 0.15, -4.8), new V(x, width(x) + 0.36, -4.8), 1.22, pearl)
      }
    }
  }
  box(1.5, 0, -2.7, 5, 46, 9, 1, bone)
  const head = new T.Group()
  root.add(head)
  head.rotation.y = 0.19
  head.position.z = -0.6
  const crown = new T.Shape()
  crown.moveTo(0, 22)
  crown.bezierCurveTo(31, 22, 25, 37, 45, 37)
  crown.lineTo(151, 34)
  crown.bezierCurveTo(179, 34, 158, 11, 177, 0)
  crown.bezierCurveTo(158, -11, 179, -34, 151, -34)
  crown.lineTo(45, -37)
  crown.bezierCurveTo(25, -37, 31, -22, 0, -22)
  crown.closePath()
  shell(crown, -16, 13, rose, 1, head)
  shell(crown, -2.2, 0.75, bodyBind, 0.2, head)
  shell(crown, -1.4, 1.1, ebony, 0.35, head)
  const trim = crown
    .getPoints(20)
    .slice(0, -1)
    .map((p) => new V(p.x, p.y, -0.55))
  part(new T.TubeGeometry(new T.CatmullRomCurve3(trim), 175, 0.55, 8, false), neckBind, 0, 0, 0, head)
  // 琴头有后仰角，绕弦和旋钮都按琴头局部坐标制作，弦在琴枕处折向各自的弦柱。
  head.updateMatrixWorld(true)
  const keyProfile = [
    [0, -6],
    [6, -6],
    [9, -4],
    [9.4, -1],
    [11, 3],
    [10.8, 5],
    [8, 6],
    [0, 6],
  ].map(([r, h]) => new T.Vector2(r, h))
  for (const side of [1, -1]) {
    for (let k = 0; k < 3; k++) {
      const x = 46 + 39 * k,
        y = side * (23 - k)
      disk(x, y, 1, 7.2, 1.7, gold, head)
      part(new T.TorusGeometry(6.6, 0.76, 8, 32), binding, x, y, 1.84, head)
      part(new T.CylinderGeometry(5.5, 5.5, 2.5, 6), gold, x, y, 3, head).rotation.x = Math.PI / 2
      disk(x, y, 6, 3.4, 7, gold, head)
      part(new T.SphereGeometry(3.86, 20, 12), gold, x, y, 9.4, head).scale.z = 0.46
      disk(x, y, -20, 9, 9, gold, head)
      rod(new V(x, y, -20), new V(x, side * 45, -20), 2.55, steel, head)
      rod(new V(x, side * 37, -20), new V(x, side * 43, -20), 3.8, gold, head)
      const button = part(new T.LatheGeometry(keyProfile, 26), gold, x, side * 49, -20, head)
      button.scale.z = 0.52
      button.rotation.x = side === 1 ? 0 : Math.PI
      const s = side === 1 ? 6 - k : 1 + k
      const wire = s > 3 ? gold : steel
      const pin = new V(x, y - side * 3.7, 6).applyMatrix4(head.matrixWorld)
      rod(new V(2, stringY(s, 0), 2.2), pin, s * 0.075 + 0.23, wire)
      const winding = Array.from({ length: 45 }, (_, j) => {
        const a = (j * Math.PI) / 11
        return new V(x + 3.7 * Math.sin(a), y - side * 3.7 * Math.cos(a), 6 + j * 0.054)
      })
      part(new T.TubeGeometry(new T.CatmullRomCurve3(winding), 48, 0.44, 5, false), wire, 0, 0, 0, head)
    }
  }
  part(new T.PlaneGeometry(68, 38), shellInlay('head'), 122, 0, 0.15, head).castShadow = false
  // 弦枕后的钟形盖板和两枚螺钉贴在琴头饰面上。
  const cover = new T.Shape()
  cover.moveTo(6, -10)
  cover.bezierCurveTo(22, -4, 50, -9, 50, 0)
  cover.bezierCurveTo(50, 9, 22, 4, 6, 10)
  cover.closePath()
  shell(cover, 0.4, 0.5, dark, 0.4, head)
  for (const x of [10, 44]) disk(x, 0, 1.35, 1.18, 0.48, binding, head)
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
    const pin = part(new T.SphereGeometry(3.6, 20, 10), bone, -664, y, 1.58)
    pin.scale.z = 0.63
    disk(-664, y, 3.8, 1.55, 0.3, dark)
    rod(new V(-664, y, 2), new V(saddle, y, stringZ(saddle)), 0.48, metal)
    const gauge = [0.215, 0.249, 0.296, 0.445, 0.535, 0.63][i]
    // 缠丝沿琴弦自己的轴向采样，远景平滑淡出，避免细密的纹理随旋转闪烁。
    const material = metal.clone()
    material.color.setHex(s > 3 ? 0xd9aa6e : 0xd2d4dc)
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
    // 保留发声段的中心线，光带直接复用这些坐标，推弦和拨弦振动时不会与琴弦错开。
    const centerline = new Float32Array((count - 24 + 1) * 3)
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
        if (k >= 24) {
          const i = (k - 24) * 3
          centerline[i] = x
          centerline[i + 1] = y
          centerline[i + 2] = h
        }
        for (let j = 0; j < 8; j++) {
          const id = k * 8 + j
          points.setXYZ(id, x, y + origins[id * 3], h + origins[id * 3 + 2])
        }
      }
      points.needsUpdate = true
      return centerline
    }
  })
  return {
    wires,
    dispose() {
      disposed = true
    },
  }
}
