import * as T from 'three'

type Pen = CanvasRenderingContext2D
// 琴体贴图按毫米绘制。细金线、花瓣与木纹共用面板 UV，旋转到斜面时不会飘离琴身。
function leaf(c: Pen, x: number, y: number, angle: number, length: number, width: number, cool: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  const pearl = c.createLinearGradient(0, -width * 0.48, length, width * 0.65)
  const colors = cool
    ? ['#548886', '#a8e6cf', '#faf4d6', '#92b8b0', '#f5e3b1']
    : ['#af7c3f', '#e7bc75', '#fff5c6', '#cba766', '#f7df9e']
  colors.forEach((color, i) => pearl.addColorStop(i / 4, color))
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(0.38 * length, -width * 0.8, 0.56 * length, -width * 0.44, length, 0)
  c.bezierCurveTo(0.7 * length, width * 0.15, 0.54 * length, width * 0.97, 0, 0)
  c.fillStyle = pearl
  c.fill()
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(length * 0.76, 0)
  c.strokeStyle = '#77503a60'
  c.lineWidth = width * 0.06
  c.stroke()
  c.restore()
}
function flower(c: Pen, x: number, y: number, r: number, turn: number) {
  for (let i = 0; i < 6; i++)
    leaf(c, x, y, turn + (i * Math.PI) / 3, r * (i % 2 ? 0.81 : 1), r * 0.45, i % 3 !== 2)
  c.fillStyle = '#fff1ad'
  c.beginPath()
  c.arc(x, y, r * 0.145, 0, Math.PI * 2)
  c.fill()
}

function spray(c: Pen) {
  const branches = [
    [285, 31, 245, 91, 180, 12, 93, 91],
    [317, 54, 264, 133, 173, 78, 93, 91],
    [270, 90, 219, 125, 159, 164, 93, 91],
    [179, 58, 158, 56, 126, 35, 91, 56],
    [218, 112, 198, 127, 194, 157, 147, 156],
    [94, 91, 73, 86, 61, 64, 55, 44],
    [94, 91, 81, 108, 67, 108, 59, 106],
    [250, 64, 225, 49, 251, 34, 239, 25],
    [152, 103, 143, 118, 122, 112, 116, 131],
    [298, 71, 279, 104, 289, 120, 271, 129],
  ]
  branches.forEach(([x, y, a, b, d, e, u, v], i) => {
    const curve = new T.CubicBezierCurve(
      new T.Vector2(x, y),
      new T.Vector2(a, b),
      new T.Vector2(d, e),
      new T.Vector2(u, v),
    )
    const gold = c.createLinearGradient(x, y, u, v)
    gold.addColorStop(0, '#b1945b')
    gold.addColorStop(0.4, '#f6e2a4')
    gold.addColorStop(0.67, '#bea269')
    gold.addColorStop(1, '#fff0b2')
    c.strokeStyle = gold
    c.lineWidth = i < 3 ? 0.96 : 0.57
    c.beginPath()
    c.moveTo(x, y)
    c.bezierCurveTo(a, b, d, e, u, v)
    c.stroke()
    const n = i < 3 ? 6 : 2
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n,
        p = curve.getPoint(t),
        dir = curve.getTangent(t)
      const scale = 1 + Math.sin(i * 7 + j * 3) * 0.22
      leaf(
        c,
        p.x,
        p.y,
        dir.angle() + (j % 2 ? 1 : -1) * (0.4 + t * 0.3),
        scale * (i < 3 ? 10 : 6),
        scale * (i < 3 ? 3.2 : 2),
        j % 3 === 0,
      )
    }
    if (i > 2) flower(c, u, v, i % 2 ? 4.2 : 3, i)
  })
  flower(c, 93, 91, 19, 0.26)
  flower(c, 156, 103, 9, 0.13)
  flower(c, 268, 83, 7, 0.6)
  flower(c, 200, 51, 5, 0.1)
  for (let i = 0; i < 32; i++) {
    const x = 86 + Math.sin(i * 6.82) * 85 + 86,
      y = 96 + Math.cos(i * 3.85) * 49
    c.fillStyle = i % 2 ? '#ffe798' : '#bddad6'
    c.beginPath()
    c.arc(x, y, 0.4 + (i % 4) * 0.2, 0, Math.PI * 2)
    c.fill()
  }
}

export function soundboard(material: T.MeshStandardMaterial) {
  const grain = material.map!
  const canvas = document.createElement('canvas')
  canvas.width = 2064
  canvas.height = 1640
  const c = canvas.getContext('2d')!
  c.scale(4, 4)
  c.translate(0, 205)
  // 深蓝边缘过渡到琴桥附近的茶色木芯，透明漆下面仍保留细密的顺纹。
  c.save()
  c.translate(268, 0)
  c.scale(1.32, 1)
  const burst = c.createRadialGradient(34, 0, 6, 0, 0, 192)
  ;['#a66741', '#854936', '#62372c', '#42242a', '#201826', '#081928', '#021324'].forEach((s, i) =>
    burst.addColorStop([0, 0.22, 0.4, 0.55, 0.69, 0.87, 1][i], s),
  )
  c.fillStyle = burst
  c.fillRect(-280, -210, 560, 420)
  c.restore()
  c.globalCompositeOperation = 'soft-light'
  c.globalAlpha = 0.67
  c.drawImage(grain.image, 0, -205, 516, 410)
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 1
  const tint = c.createLinearGradient(170, -200, 300, 200)
  tint.addColorStop(0, '#53899746')
  tint.addColorStop(0.5, '#54353912')
  tint.addColorStop(1, '#00122e7a')
  c.fillStyle = tint
  c.fillRect(0, -205, 516, 410)
  spray(c)
  c.save()
  c.scale(1, -1)
  spray(c)
  c.restore()
  // 音孔边的嵌花和弦枕、指板分开，实际会被琴弦和指板遮挡。
  for (const [radius, thick, col] of [
    [61, 16, '#120f19'],
    [52, 1, '#edcf8b'],
    [54, 0.65, '#d9ab69'],
    [66, 0.8, '#f8d493'],
    [68, 0.5, '#d19e63'],
    [72, 0.48, '#ad885d'],
  ] as const) {
    c.strokeStyle = col
    c.lineWidth = thick
    c.beginPath()
    c.arc(344, 0, radius, 0, Math.PI * 2)
    c.stroke()
  }
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14,
      b = a + Math.PI / 28
    flower(c, 344 + 60 * Math.cos(a), 60 * Math.sin(a), i % 2 ? 3.1 : 5.4, a)
    leaf(c, 344 + 60 * Math.cos(b), 60 * Math.sin(b), b + 1.57, 3.2, 1.35, false)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.repeat.set(1 / 516, 1 / 410)
  map.offset.set(870 / 516, 0.5)
  map.anisotropy = 4
  grain.dispose()
  return new T.MeshPhysicalMaterial({
    map,
    roughness: 0.42,
    clearcoat: 0.21,
    clearcoatRoughness: 0.32,
    specularIntensity: 0.24,
  })
}

export function shellInlay() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.translate(128, 128)
  c.fillStyle = '#130f19'
  c.fillRect(-128, -128, 256, 256)
  c.lineWidth = 5
  c.strokeStyle = '#deb476'
  c.beginPath()
  c.arc(0, 0, 122, 0, 2 * Math.PI)
  c.stroke()
  flower(c, 0, 0, 112, 0.51)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x8a9386, roughness: 0.3 })
}
