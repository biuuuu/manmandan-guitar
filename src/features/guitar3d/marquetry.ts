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
  map.anisotropy = 8
  return { c, map }
}

// 可重复的二维值噪声，用于玳瑁护板等程序化细节。
function createNoise2D(seedStart: number) {
  let seed = seedStart
  const grid = Float32Array.from({ length: 4096 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  const pick = (x: number, y: number) => grid[((x & 63) + (y & 63) * 64) & 4095]
  const value = (x: number, y: number) => {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const u = x - i
    const v = y - j
    const su = u * u * (3 - 2 * u)
    const sv = v * v * (3 - 2 * v)
    return T.MathUtils.lerp(
      T.MathUtils.lerp(pick(i, j), pick(i + 1, j), su),
      T.MathUtils.lerp(pick(i, j + 1), pick(i + 1, j + 1), su),
      sv,
    )
  }
  return (x: number, y: number) =>
    value(x, y) * 0.56 + value(x * 2.03 + 11.7, y * 2.07 + 5.3) * 0.28 + value(x * 4.11, y * 4.17) * 0.16
}

// 低饱和度淡贝母音孔环：配合暖琥珀原木面板，避免艳绿和刺眼亮白。
function abalone(c: Pen, r: number, thickness: number, count: number) {
  const colors = ['#78837e', '#c6bba4', '#8e9c94', '#d8cfba', '#a2aea6', '#818c8b', '#bdb39e', '#a39a89']
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count
    c.save()
    c.rotate(a)
    const length = (2 * Math.PI * r) / count
    const gradient = c.createLinearGradient(r - 1, 0, r + 1, length)
    for (let k = 0; k <= 4; k++) {
      const id = Math.floor((1 + Math.sin(i * 27.3 + k * 2.17 + i * k * 0.6)) * 3.99)
      gradient.addColorStop(k / 4, colors[id])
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
    [49.8, 3.4, '#1e130e'],
    [51.4, 0.75, '#c9aa80'],
    [52.3, 0.55, '#261812'],
    [57.8, 7.6, '#1f140f'],
    [54.7, 0.72, '#cfb186'],
    [60.9, 0.72, '#cfb186'],
    [57.8, 4.4, '#32231a'],
    [63.2, 1.35, '#21150f'],
    [64.1, 0.65, '#c8a87d'],
    [64.8, 0.5, '#332117'],
  ] as const) {
    c.strokeStyle = color
    c.lineWidth = thick
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.stroke()
  }
  abalone(c, 57.8, 3.1, 96)
  c.restore()
}

// 绘制面板外缘细镶线与音孔饰环，与实木纹理叠加而不显生硬白边。
function drawTrim(c: Pen, edge: T.Vector2[]) {
  const line = new Path2D()
  edge.forEach((p) => line.lineTo(p.x, p.y))
  line.closePath()
  c.lineJoin = 'round'
  for (const [w, col] of [
    [9.4, '#24140e'],
    [7.8, '#b89166'],
    [5.4, '#1e130e'],
    [4.2, '#cfa97b'],
    [2.8, '#231610'],
  ] as const) {
    c.strokeStyle = col
    c.lineWidth = w
    c.stroke(line)
  }
  rosette(c)
}

// 使用实拍感云杉/红松对拼木纹并从中生成粗糙度与凹凸贴图；贴图未解码前先以熟化蜂蜜色底图占位。
export function soundboard(edge: T.Vector2[]) {
  const width = 516
  const height = 410
  const x0 = -870
  const y0 = -205
  const { c, map } = panel(width, height, x0, y0, 4)

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = width * 2
  roughCanvas.height = height * 2
  const rp = roughCanvas.getContext('2d')!
  rp.scale(2, -2)
  rp.translate(-x0, -y0 - height)
  rp.fillStyle = '#5c5c5c'
  rp.fillRect(x0, y0, width, height)

  const roughnessMap = new T.CanvasTexture(roughCanvas)
  roughnessMap.repeat.set(1 / width, 1 / height)
  roughnessMap.offset.set(-x0 / width, -y0 / height)
  roughnessMap.anisotropy = 8

  const bumpMap = new T.CanvasTexture(roughCanvas)
  bumpMap.repeat.set(1 / width, 1 / height)
  bumpMap.offset.set(-x0 / width, -y0 / height)
  bumpMap.anisotropy = 8

  c.fillStyle = '#a46f3f'
  c.fillRect(x0, y0, width, height)
  drawTrim(c, edge)

  const material = new T.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.24,
    roughness: 0.94,
    metalness: 0,
    clearcoat: 0.62,
    clearcoatRoughness: 0.14,
    specularIntensity: 0.44,
    envMapIntensity: 0.78,
  })

  // 解码完成后对木纹做温和的熟化蜂蜜色校色与对拼 mirrored bookmatch，避免过橘或发白。
  function applyImage(img: HTMLImageElement) {
    const bw = 1024
    const bh = 512
    const woodCanvas = document.createElement('canvas')
    woodCanvas.width = bw
    woodCanvas.height = bh
    const wc = woodCanvas.getContext('2d')!
    wc.drawImage(img, 0, 0, bw, bh)
    const pixels = wc.getImageData(0, 0, bw, bh)

    const rCanvas = document.createElement('canvas')
    rCanvas.width = bw
    rCanvas.height = bh
    const rc = rCanvas.getContext('2d')!
    const rPixels = rc.createImageData(bw, bh)

    const d = pixels.data
    const rd = rPixels.data
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]
      const g = d[i + 1]
      const b = d[i + 2]
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
      // 略压低橙色饱和度与整体亮度，呈现温润厚实的熟化蜂蜜原木色。
      const gray = lum * 255
      d[i] = T.MathUtils.clamp((gray + (r - gray) * 0.78) * 0.82, 0, 255)
      d[i + 1] = T.MathUtils.clamp((gray + (g - gray) * 0.78) * 0.81, 0, 255)
      d[i + 2] = T.MathUtils.clamp((gray + (b - gray) * 0.78) * 0.84, 0, 255)

      // 晚材深纹更紧实平滑，早材略哑；同源凹凸让斜光照出真实木孔起伏。
      const rv = Math.round(T.MathUtils.clamp(0.24 + (lum - 0.35) * 0.34, 0.22, 0.48) * 255)
      rd[i] = rd[i + 1] = rd[i + 2] = rv
      rd[i + 3] = 255
    }
    wc.putImageData(pixels, 0, 0)
    rc.putImageData(rPixels, 0, 0)

    c.save()
    c.clearRect(x0, y0, width, height)
    for (const sign of [1, -1]) {
      c.save()
      c.scale(1, sign)
      c.drawImage(woodCanvas, x0, 0, width, 206)
      c.restore()
    }
    // 两半对拼木板存在极轻微的反光方向差（runout），让中缝更真实自然。
    c.fillStyle = 'rgba(62, 34, 16, 0.065)'
    c.fillRect(x0, 0, width, 206)
    c.fillStyle = 'rgba(54, 30, 14, 0.16)'
    c.fillRect(x0, -0.35, width, 0.7)
    drawTrim(c, edge)
    c.restore()
    map.needsUpdate = true

    rp.save()
    rp.clearRect(x0, y0, width, height)
    for (const sign of [1, -1]) {
      rp.save()
      rp.scale(1, sign)
      rp.drawImage(rCanvas, x0, 0, width, 206)
      rp.restore()
    }
    rp.restore()
    roughnessMap.needsUpdate = true
    bumpMap.needsUpdate = true
  }

  return { material, applyImage }
}

// 从玫瑰木实拍纹理派生深乌木指板与琴桥纹理，保留真实木孔细节。
export function makeEbonyTexture(roseImg: HTMLImageElement) {
  const bw = 1024
  const bh = 512
  const canvas = document.createElement('canvas')
  canvas.width = bw
  canvas.height = bh
  const c = canvas.getContext('2d')!
  c.drawImage(roseImg, 0, 0, bw, bh)
  const pixels = c.getImageData(0, 0, bw, bh)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255
    d[i] = T.MathUtils.clamp((16 + lum * 48) * 1.05, 0, 255)
    d[i + 1] = T.MathUtils.clamp((13 + lum * 36) * 1.0, 0, 255)
    d[i + 2] = T.MathUtils.clamp((13 + lum * 31) * 0.96, 0, 255)
  }
  c.putImageData(pixels, 0, 0)
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.repeat.set(1 / 280, 1 / 78)
  map.anisotropy = 8
  return map
}

// 经典深琥珀玳瑁护板：衬托熟化蜂蜜原木面板，层次温润通透。
export function tortoise() {
  const { c, map } = panel(220, 110, -634, -118, 3)
  const fbm = createNoise2D(19)
  const warp = createNoise2D(73)
  const img = c.createImageData(c.canvas.width, c.canvas.height)
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const u = x / 46 + (warp(x / 18, y / 18) - 0.5) * 0.72
      const v = y / 34 + (warp(x / 25 + 7, y / 22 + 3) - 0.5) * 0.85
      const n = fbm(u, v) * 0.68 + fbm(u * 2.4 + 3.1, v * 2.4 + 1.9) * 0.32
      const t = T.MathUtils.smoothstep(n, 0.42, 0.88)
      const i = (y * img.width + x) * 4
      img.data[i] = 34 + t * 112
      img.data[i + 1] = 16 + t * t * 56
      img.data[i + 2] = 12 + t * 14
      img.data[i + 3] = 255
    }
  }
  c.putImageData(img, 0, 0)
  return new T.MeshPhysicalMaterial({
    map,
    roughness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.11,
    specularIntensity: 0.52,
    envMapIntensity: 0.9,
  })
}

// 贝母两半的色带沿叶脉错开，同一枚镶片里同时保留暖白和青绿的反光。
function petal(c: Pen, length: number, width: number, jade: boolean) {
  const colors = jade
    ? ['#527d7c', '#9fd6bd', '#e6f2d4', '#78b8af', '#c9e6dc']
    : ['#b88a47', '#f6dda3', '#fff6db', '#c0ced0', '#f8f1d0']
  for (const side of [-1, 1]) {
    const color = c.createLinearGradient(0, 0, side * width, length)
    colors.forEach((tone, i) => color.addColorStop(side === 1 ? i / 4 : 1 - i / 4, tone))
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(side * width, length * 0.26, side * width, length * 0.54, 0, length)
    c.quadraticCurveTo(-0.16 * width, length * 0.52, 0, 0)
    c.fill()
  }
}

function fretInlay(c: Pen, flower: boolean) {
  if (flower) {
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4)
      petal(c, i % 2 ? 3.75 : 4.46, 1.29, i % 2 === 0)
    }
  } else {
    // 两枚叶片顺着木纹略微错开，中心的圆点落在三、四弦之间。
    for (const jade of [true, false]) {
      c.save()
      c.rotate((jade ? 0 : Math.PI) + 0.38)
      c.translate(0, 0.68)
      petal(c, 5.74, 2.03, jade)
      c.restore()
    }
  }
  const bead = c.createRadialGradient(-0.35, 0.42, 0.06, 0, 0, 1.15)
  bead.addColorStop(0, '#fffad0')
  bead.addColorStop(0.57, '#f4c46e')
  bead.addColorStop(1, '#94602b')
  c.fillStyle = bead
  c.beginPath()
  c.arc(0, 0, 1.08, 0, Math.PI * 2)
  c.fill()
}

export function shellInlay(variant: 'leaves' | 'flower' | 'head') {
  const width = variant === 'head' ? 68 : 10
  const height = variant === 'head' ? 38 : variant === 'leaves' ? 14 : 10
  const { c, map } = panel(width, height, -width / 2, -height / 2, variant === 'head' ? 12 : 24)
  map.repeat.set(1, 1)
  map.offset.set(0, 0)
  function star(x: number, y: number, a: number, b: number) {
    const color = c.createLinearGradient(x - a, y - b, x + a, y + b)
    const ramp = ['#bdb7a6', '#e0dacb', '#ece6d8', '#cdd3cb', '#e2dccd', '#b8b2a2']
    ramp.forEach((tone, i) => color.addColorStop(i / 5, tone))
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x - a, y)
    c.quadraticCurveTo(x - 0.16 * a, y - 0.14 * b, x, y - b)
    c.quadraticCurveTo(x + 0.16 * a, y - 0.14 * b, x + a, y)
    c.quadraticCurveTo(x + 0.16 * a, y + 0.14 * b, x, y + b)
    c.quadraticCurveTo(x - 0.16 * a, y + 0.14 * b, x - a, y)
    c.closePath()
    c.fill()
  }
  function crescent(x: number, y: number, outer: number, cutX: number, cutY: number, cutR: number) {
    const moon = c.createLinearGradient(x - outer, y - outer, x + outer, y + outer)
    ;['#c2a982', '#e4dac7', '#c8cec6', '#e6decb', '#c6ad86'].forEach((v, i) => moon.addColorStop(i / 4, v))
    c.fillStyle = moon
    c.beginPath()
    c.arc(x, y, outer, 0, Math.PI * 2)
    c.fill()
    c.globalCompositeOperation = 'destination-out'
    c.beginPath()
    c.arc(x + cutX, y + cutY, cutR, 0, Math.PI * 2)
    c.fill()
    c.globalCompositeOperation = 'source-over'
  }
  if (variant === 'head') {
    crescent(17, 0, 13, -6, 3, 12)
    star(12, 3, 6, 5)
    star(1, -3, 3, 2)
    star(-19, 0, 7, 3.8)
  } else {
    fretInlay(c, variant === 'flower')
  }
  return new T.MeshStandardMaterial({
    map,
    alphaTest: 0.28,
    roughness: 0.26,
    metalness: 0.14,
    emissive: 0x050403,
    envMapIntensity: 0.82,
  })
}
