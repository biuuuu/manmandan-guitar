import * as T from 'three'

type Pen = CanvasRenderingContext2D
// 与几何体共用毫米坐标，贴花、包边、音孔在不同机位下都贴合木面。
function panel(width: number, height: number, x: number, y: number, scale = 4) {
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const c = canvas.getContext('2d')!
  c.scale(scale, -scale)
  c.translate(-x, -y - height)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.repeat.set(1 / width, 1 / height)
  map.offset.set(-x / width, -y / height)
  map.anisotropy = 4
  return { c, map }
}

// 让每片贝母的色带和接缝固定在木面，不随重新打开练习室变化。
function abalone(c: Pen, r: number, thickness: number, count: number) {
  const colors = ['#4c756e', '#d9d6a6', '#76ada0', '#f3eacc', '#8fc3ba', '#739699', '#b9d9b7', '#b7a693']
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count
    c.save()
    c.rotate(a)
    const length = (2 * Math.PI * r) / count
    const gradient = c.createLinearGradient(r - 1, 0, r + 1, length)
    for (let k = 0; k <= 5; k++) {
      const id = Math.floor((1 + Math.sin(i * 35.5 + k * 2.34 + i * k)) * 3.99)
      gradient.addColorStop(k / 5, colors[id])
    }
    c.strokeStyle = gradient
    c.lineWidth = thickness
    c.beginPath()
    c.arc(0, 0, r, 0, (Math.PI * 2) / count - 0.002)
    c.stroke()
    c.restore()
  }
}

function rosette(c: Pen) {
  c.save()
  c.translate(-526, 0)
  for (const [radius, thick, color] of [
    [50, 4, '#20100b'],
    [51.2, 0.8, '#f8d596'],
    [58.4, 9.4, '#1a1011'],
    [54.8, 0.75, '#ffe0ad'],
    [62, 0.75, '#ffe0ad'],
    [58.4, 5.1, '#b99159'],
    [58.4, 4.4, '#312117'],
    [65.4, 1.85, '#2c140c'],
    [65.4, 0.65, '#ffdb9c'],
  ] as const) {
    c.strokeStyle = color
    c.lineWidth = thick
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.stroke()
  }
  abalone(c, 58.4, 3.8, 84)
  c.restore()
}

export function soundboard(material: T.MeshStandardMaterial, edge: T.Vector2[]) {
  const { c, map } = panel(516, 410, -870, -205)
  const grain = material.map!
  // 对拼面板从中缝展开，两侧共享纹理。细密横丝叠在起伏的虎斑纹上。
  for (const sign of [1, -1]) {
    c.save()
    c.scale(1, sign)
    c.drawImage(grain.image, -870, 0, 516, 206)
    c.restore()
  }
  c.globalCompositeOperation = 'overlay'
  const light = c.createLinearGradient(-720, 150, -510, -170)
  light.addColorStop(0, '#eeaa8668')
  light.addColorStop(0.5, '#ffbe7869')
  light.addColorStop(1, '#74361a81')
  c.fillStyle = light
  c.fillRect(-870, -205, 516, 410)
  c.globalCompositeOperation = 'source-over'
  // 在低分辨率遮罩上沿外形逐层收窄茶色漆，凹入的缺角也有同样的渐变宽度。
  const mask = document.createElement('canvas')
  mask.width = 516
  mask.height = 410
  const shade = mask.getContext('2d')!
  shade.translate(870, 205)
  const line = new Path2D()
  edge.forEach((p) => line.lineTo(p.x, p.y))
  line.closePath()
  shade.lineJoin = c.lineJoin = 'round'
  for (let i = 60; i > 0; i--) {
    const t = i / 60
    shade.lineWidth = 200 * t
    shade.strokeStyle = t > 0.55 ? '#8a250914' : t > 0.25 ? '#5110021b' : '#1c090721'
    shade.globalAlpha = (1 - t) * 0.92
    shade.stroke(line)
  }
  c.drawImage(mask, -870, -205, 516, 410)
  for (const [w, col] of [
    [12, '#220f09'],
    [10.7, '#e4b974'],
    [9.4, '#261813'],
    [6.4, '#fbe3ae'],
    [5.1, '#25201c'],
    [3.6, '#ffe8c2'],
  ] as const) {
    c.strokeStyle = col
    c.lineWidth = w
    c.stroke(line)
  }
  rosette(c)
  grain.dispose()
  return new T.MeshPhysicalMaterial({
    map,
    roughness: 0.48,
    clearcoat: 0.29,
    clearcoatRoughness: 0.33,
    specularIntensity: 0.23,
  })
}
// 玳瑁护板由几层不同尺度的色块交叠。只在创建琴体时烘焙，播放期间不再计算噪声。
export function tortoise() {
  const { c, map } = panel(220, 110, -634, -118, 3)
  let seed = 19
  const field = Float32Array.from({ length: 4096 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  const sample = (x: number, y: number) => field[(x + y * 64) & 4095]
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const u = T.MathUtils.smoothstep(x - i, 0, 1),
      v = T.MathUtils.smoothstep(y - j, 0, 1)
    return T.MathUtils.lerp(
      T.MathUtils.lerp(sample(i, j), sample(i + 1, j), u),
      T.MathUtils.lerp(sample(i, j + 1), sample(i + 1, j + 1), u),
      v,
    )
  }
  const img = c.createImageData(c.canvas.width, c.canvas.height)
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const u = x / 39 + noise(x / 13, y / 15) * 0.32
      const v = y / 28 + noise(x / 23, y / 18) * 0.6
      const n = noise(u, v) * 0.6 + noise(u * 2.7, v * 2.7) * 0.26 + noise(u * 6, v * 6) * 0.14
      const t = T.MathUtils.smoothstep(n, 0.44, 0.92)
      const i = (y * img.width + x) * 4
      img.data[i] = 24 + t * 105
      img.data[i + 1] = 12 + t * t * 53
      img.data[i + 2] = 13 + t * 7
      img.data[i + 3] = 255
    }
  c.putImageData(img, 0, 0)
  return new T.MeshPhysicalMaterial({
    map,
    roughness: 0.43,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    specularIntensity: 0.3,
  })
}

// 琴头月牙和指板的梭形品记使用同一组珠光色。实心区域写入深度，留白处仍露出乌木。
export function shellInlay(head = false) {
  const width = head ? 68 : 10,
    height = head ? 38 : 6.2
  const { c, map } = panel(width, height, -width / 2, -height / 2, head ? 10 : 30)
  // 贴在 PlaneGeometry 上时使用标准的 0..1 UV。
  map.repeat.set(1, 1)
  map.offset.set(0, 0)
  function star(x: number, y: number, a: number, b: number) {
    const color = c.createLinearGradient(x - a, y - b, x + a, y + b)
    const ramp = ['#728d92', '#d5eaca', '#fff3ca', '#a6cec7', '#fef9d8', '#8bafac']
    ramp.forEach((tone, i) => color.addColorStop(i / 5, tone))
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x - a, y)
    c.quadraticCurveTo(x - 0.2 * a, y - 0.16 * b, x, y - b)
    c.quadraticCurveTo(x + 0.2 * a, y - 0.16 * b, x + a, y)
    c.quadraticCurveTo(x + 0.2 * a, y + 0.16 * b, x, y + b)
    c.quadraticCurveTo(x - 0.2 * a, y + 0.16 * b, x - a, y)
    c.closePath()
    c.fill()
  }
  if (head) {
    const moon = c.createLinearGradient(14, -12, 24, 12)
    ;['#e1af67', '#fff6d5', '#a2cfc1', '#fff9d6', '#f5bf72'].forEach((v, i) => moon.addColorStop(i / 4, v))
    c.fillStyle = moon
    c.beginPath()
    c.arc(17, 0, 13, 0, Math.PI * 2)
    c.fill()
    c.globalCompositeOperation = 'destination-out'
    c.beginPath()
    c.arc(11, 3, 12, 0, Math.PI * 2)
    c.fill()
    c.globalCompositeOperation = 'source-over'
    star(12, 3, 6, 5)
    star(1, -3, 3, 2)
    star(-19, 0, 7, 3.8)
  } else {
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, side)
      const pearl = c.createLinearGradient(0, -2, 3.5, 2.8)
      pearl.addColorStop(0, '#719f9c')
      pearl.addColorStop(0.45, '#fff2ca')
      pearl.addColorStop(1, '#a9d4c6')
      c.fillStyle = pearl
      c.beginPath()
      c.moveTo(0.2, -2.96)
      c.lineTo(4.9, 0)
      c.lineTo(0.2, 2.96)
      c.lineTo(1.03, 0)
      c.fill()
      c.restore()
    }
  }
  return new T.MeshStandardMaterial({
    map,
    alphaTest: 0.34,
    emissiveMap: map,
    emissive: 0x787970,
    roughness: 0.27,
  })
}
