import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { instrument, stringZ, inlayFrets } from './instrument'
import { handSurface, v, type Rig } from './hand'
import {
  blendRig,
  landing,
  leftHand,
  rightHand,
  smooth,
  slideTrail,
  stringStrike,
  type Moment,
} from './motion'
import { createResonance } from './resonance'
import { fretX, stringY } from './plan'
import spruceUrl from './spruce.webp'
import rosewoodUrl from './rosewood.webp'

export const views = ['左手', '琴手视角', '指尖', '右手', '双手全景'] as const
export type View = (typeof views)[number]
export type Settings = {
  view: View
  opacity: number
  guides: boolean
  effects: boolean
  anticipate: boolean
  inset: boolean
  reset: number
}
export function createStudio(canvas: HTMLCanvasElement, labels: HTMLCanvasElement, capo: number) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  // 电影感色调映射让浅色原木的高光平滑过渡，避免亮部发白过曝。
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.96
  const ctx = labels.getContext('2d')!
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(19, 1, 1, 6000)
  const pickingCamera = new T.PerspectiveCamera(24, 1.84, 1, 1800)
  pickingCamera.position.set(-460, -55, 259)
  pickingCamera.lookAt(-526, 2, 10)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.rotateSpeed = 0.55
  controls.zoomSpeed = 0.8
  controls.touches.TWO = T.TOUCH.DOLLY_ROTATE
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const reflection = pmrem.fromScene(room, 0.025)
  room.dispose()
  pmrem.dispose()
  scene.environment = reflection.texture
  scene.environmentIntensity = 0.62
  // 主光改用更斜的侧前方角度，在琴面、琴桥与指板边缘拉出自然的明暗层次。
  const light = new T.DirectionalLight(0xfff2df, 1.78)
  light.position.set(-760, 520, 480)
  // 主光投影让抬指高度可见。把阴影贴图集中在琴弦和两个手掌的活动范围。
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  light.target.position.set(-322, 0, 0)
  scene.add(light.target)
  light.castShadow = true
  Object.assign(light.shadow.camera, { left: -470, right: 470, top: 245, bottom: -245, near: 350, far: 1500 })
  light.shadow.mapSize.set(2048, 1024)
  light.shadow.normalBias = 0.34
  light.shadow.bias = -0.00014
  // 冷青轮廓补光呼应玻璃花房环境色，柔和勾出缺角与琴头边缘。
  const fill = new T.DirectionalLight(0x9bc7e6, 0.58)
  fill.position.set(280, -240, 260)
  scene.add(light, fill, new T.HemisphereLight(0xf6efe6, 0x3b261c, 0.38))
  const guitar = new T.Group()
  scene.add(guitar)
  let dirty = true
  const { wires, dispose: disposeGuitar } = instrument(guitar, capo, { spruceUrl, rosewoodUrl }, () => {
    dirty = true
  })
  const lights = createResonance(scene)
  const drawLeft = handSurface(scene),
    drawRight = handSurface(scene)
  let w = 0,
    h = 0
  let view: View | undefined,
    reset = -1,
    initialDistance = 0,
    lastTime = 0,
    lastPose: Moment['pose'] | undefined
  let before: { left: Rig; right: Rig } | undefined, current: typeof before
  let jumpTime = 0
  const focus = v()
  const project = (p: T.Vector3) => {
    p.project(camera)
    return [(1 + p.x) * w * 0.5, (1 - p.y) * h * 0.5]
  }
  function marker(x: number, y: number, txt: string, active: boolean, outline = false) {
    const open = txt === '0' || txt === '?'
    const r = Math.max(6, Math.min(16, w * 0.021, h * 0.038)) * (open ? 0.84 : 1)
    const arc = (radius: number) => {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
    }
    const gold = active && !open
    const colour = gold ? '#ffe2a1' : '#a4eee3'
    ctx.save()
    ctx.lineWidth = 1
    if (outline) {
      arc(r * 0.9)
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = 'rgba(255,245,216,.85)'
      ctx.stroke()
    } else {
      // 当前音有暖色光晕；留指只描轮廓，给同时出现的指尖留出空间。
      const glow = ctx.createRadialGradient(x, y, r * 0.76, x, y, r * 2.15)
      glow.addColorStop(0, gold ? '#ffc965aa' : open ? '#68d9f196' : '#86f9f032')
      glow.addColorStop(1, 'transparent')
      ctx.fillStyle = glow
      arc(r * 2.15)
      ctx.fill()
      arc(r + 1.5)
      ctx.strokeStyle = gold ? '#fff1cfa0' : '#b8fff36b'
      ctx.stroke()
      arc(r)
      ctx.fillStyle = gold ? '#ffe6ae' : open ? '#b7ecee' : '#163e45e8'
      ctx.fill()
      ctx.strokeStyle = gold ? '#976434' : open ? '#528592' : colour
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.fillStyle = active ? '#1e1926' : '#c8fff1'
      ctx.font = 'bold ' + Math.max(10, r * 1.16) + 'px system-ui'
      ctx.fillText(txt, x, y + 0.2)
    }
    ctx.restore()
  }
  // 小窗与主视图共用同一帧的骨架和琴弦，避免独立时钟造成左右手错拍。
  function drawInset(left: Rig, tips: ReturnType<typeof rightHand>['tips'], guides: boolean) {
    // 只利用琴颈下方的留白。放大、转到背面或移到琴身上方时让出画面。
    if (camera.position.z < initialDistance * 0.8 || focus.x < -195) return
    const offset = 10
    const edge = project(v(focus.x - 135, -27, 0))[1]
    // 用手指外缘约束窗宽。手腕先行时以当前骨架为准，滑到高把位也不会覆盖小指。
    let room = w
    for (const digit of left.digits) {
      for (const joint of digit) {
        const [x, y] = project(joint.clone().add(v(-10, 0, 0)))
        if (y > h * 0.7) room = Math.min(room, x - offset - 6)
      }
    }
    const height = Math.floor(
      Math.min(138, h * 0.222, w * 0.098, h - edge - offset - 6, room / pickingCamera.aspect),
    )
    if (height < 52) return
    const width = Math.round(height * pickingCamera.aspect)
    const top = h - height - offset
    renderer.setScissor(offset, offset, width, height)
    renderer.setViewport(offset, offset, width, height)
    renderer.setScissorTest(true)
    renderer.shadowMap.autoUpdate = false
    renderer.render(scene, pickingCamera)
    renderer.shadowMap.autoUpdate = true
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, w, h)

    ctx.save()
    ctx.lineWidth = 1
    ctx.strokeStyle = '#efd6a498'
    ctx.strokeRect(offset + 0.5, top + 0.5, width - 1, height - 1)
    if (guides) {
      // 小窗面积有限，只点亮当前拨弦手指，不重复覆盖六根琴弦。
      for (const { tip, code } of tips) {
        const p = tip.clone().project(pickingCamera)
        const x = offset + ((1 + p.x) * width) / 2,
          y = top + ((1 - p.y) * height) / 2
        if (x < offset + 7 || x > offset + width - 7 || y < top + 7 || y > top + height - 7) continue
        ctx.beginPath()
        ctx.arc(x, y, 7, 0, Math.PI * 2)
        ctx.fillStyle = '#ffe6ae'
        ctx.fill()
        ctx.strokeStyle = '#523813'
        ctx.stroke()
        ctx.font = 'bold 10px system-ui'
        ctx.fillStyle = '#231f25'
        ctx.fillText(code.toUpperCase(), x, y)
      }
    }
    ctx.restore()
  }
  // 弦号与琴枕或变调夹一同投影，缩小后间距不够时宁可隐藏，也不盖住空弦标记。
  function stringNumbers() {
    const x = fretX(capo) + (capo ? 6 : 1.5),
      z = capo ? 12.6 : 2
    const [x1, y1] = project(v(x, stringY(1, x), z))
    const [x6, y6] = project(v(x, stringY(6, x), z))
    const gap = (y1 - y6) / 5
    if (gap < 17 || Math.abs(x6 - x1) > gap * 1.5 || camera.position.z < 80) return
    ctx.save()
    ctx.font = 'bold ' + Math.min(13, gap * 0.46) + 'px system-ui'
    ctx.fillStyle = capo ? '#ffe2a1' : '#463630'
    for (let s = 1; s <= 6; s++) {
      const [px, py] = project(v(x, stringY(s, x), z))
      ctx.fillText(String(s), px, py)
    }
    ctx.restore()
  }
  const resize = () => {
    const b = canvas.getBoundingClientRect()
    w = b.width
    h = b.height
    if (!w || !h) return
    const scale = Math.min(window.devicePixelRatio || 1, w > 900 ? 1.5 : 2)
    renderer.setPixelRatio(scale)
    renderer.setSize(w, h, false)
    labels.width = w * scale
    labels.height = h * scale
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    view = undefined
    dirty = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  controls.addEventListener('change', () => {
    dirty = true
  })
  function draw(m: Moment, settings: Settings, now: number, refresh: boolean) {
    if (!w || !h) return false
    const { pose, next, playing, seconds } = m
    if (
      !playing &&
      !dirty &&
      !refresh &&
      pose === lastPose &&
      !before &&
      view === settings.view &&
      reset === settings.reset
    )
      return false
    const a = leftHand(m, capo),
      b = rightHand(m)
    if (lastPose !== pose) {
      if (!playing && current) {
        before = current
        jumpTime = now
      }
      lastPose = pose
    }
    if (before) {
      const t = smooth((now - jumpTime) / 235)
      if (t >= 1 || playing) before = undefined
      else {
        blendRig(before.left, a.rig, t, 'left')
        blendRig(before.right, b.rig, t, 'right')
      }
    }
    current = { left: a.rig, right: b.rig }
    const right = settings.view === '右手',
      wide = settings.view === '双手全景',
      macro = settings.view === '指尖',
      player = settings.view === '琴手视角'
    const direction = wide
      ? v(-0.045, 0.18, 1)
      : right
        ? v(0.38, -0.3, 1)
        : macro
          ? v(0.48, 0.52, 1)
          : player
            ? v(0.08, 1, 0.57)
            : v(0.1, 0.14, 1)
    const portrait = camera.aspect < 0.92
    // 手机全景由宽度决定镜头距离，给琴尾和琴头各留一段空隙。
    const minWidth = wide ? 1125 : right ? 162 : macro ? 118 : player ? 168 : portrait ? 142 : 174
    const minHeight = wide ? 452 : right ? 164 : macro ? 78 : player ? 113 : 94
    const home = wide
      ? v(-362, -45, -29)
      : right
        ? v(-538, 5, 18)
        : v(a.anchor, macro ? -7 : portrait ? -26 : player ? -6 : -10, 5)
    const delta = Math.min(90, now - lastTime)
    lastTime = now
    const distance =
      (Math.max(minHeight, minWidth / camera.aspect) * 0.5) / Math.tan((camera.fov * Math.PI) / 360)
    // 常用的低把位保持镜头不动。手腕离开中央区域后才跟随，保留用户的旋转角度和缩放。
    if (!wide && !right && !macro) {
      const span = Math.max(minWidth, camera.aspect * minHeight)
      const margin = Math.max(5, (span - 172) * 0.5)
      const base = fretX(capo) - Math.min(96, span * 0.35)
      home.x = base + Math.sign(a.anchor - base) * Math.max(0, Math.abs(a.anchor - base) - margin)
    }
    if (view !== settings.view || reset !== settings.reset) {
      reset = settings.reset
      view = settings.view
      focus.copy(home)
      initialDistance = distance
      controls.target.copy(home)
      camera.up.copy(player ? v(0, 0, 1) : v(wide ? 0.128 : right ? 0 : 0.052, 1, 0).normalize())
      camera.position.copy(direction.normalize().multiplyScalar(distance).add(home))
      controls.minDistance = initialDistance * 0.35
      controls.maxDistance = initialDistance * 2.4
      // 全景中提高近裁面的距离，保留贴近木面的镶嵌细节。远裁面需容纳窄屏拉远后的整把琴。
      camera.near = wide ? 30 : 1
      camera.far = Math.max(6000, controls.maxDistance + 700)
      camera.updateProjectionMatrix()
      controls.update()
    } else {
      focus.lerp(home, 1 - Math.exp(-delta / 75))
      camera.position.add(focus).sub(controls.target)
      controls.target.copy(focus)
      controls.update()
    }
    drawLeft(a.rig, settings.opacity)
    drawRight(b.rig, settings.opacity)
    const sounding = pose.step.rest || pose.step.hold ? [] : pose.step.notes
    const lit = playing && settings.effects && pose.step.action !== 'mute' && pose.step.action !== 'tap'
    lights.begin(lit ? m : undefined, a.anchor)
    wires.forEach((update, index) => {
      const s = index + 1
      const strike = stringStrike(m, s)
      const hit = !!strike && (!playing || strike.age >= 0)
      const contact = a.stops.filter((f) => f.last <= s && f.first >= s).sort((p, q) => p.x - q.x)[0]
      const x = contact?.x ?? fretX(capo)
      const d = contact && hit ? a.bend : 0
      const age = strike?.age ?? 0
      // 连奏沿用前一音的余振，断音迅速止振，不再出现重复拨弦的振幅。
      const damping = pose.step.staccato ? 32 : 6
      const amplitude = pose.linkedStrings.includes(s) ? 0.36 : 1.45
      const vib =
        playing && hit && age >= 0 && pose.step.action !== 'mute' ? Math.exp(-age * damping) * amplitude : 0
      const line = update(
        x,
        d,
        vib,
        hit,
        seconds * 73 + s,
        !!contact?.harmonic || pose.step.action === 'mute',
      )
      if (!lit || !hit || !strike) return
      const open = sounding.some((p) => p.string === s && p.fret === 0)
      // 换把时指尖已离开，不要把失去按弦点的音重新画成空弦。
      if (!contact && !open) return
      lights.pulse(s, line, age, strike.pickX, open, !!contact?.harmonic)
      if (contact) {
        const trail = slideTrail(m, s, capo, x)
        if (trail) lights.slide(s, trail.from, x, trail.power)
      }
    })
    lights.flush()
    renderer.render(scene, camera)
    ctx.clearRect(0, 0, w, h)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (settings.inset && view === '左手' && w >= 680) drawInset(a.rig, b.tips, settings.guides)
    if (settings.guides && !wide) {
      if (!right) {
        // 指号是叠在画面上的二维标注。转向琴背时逐步淡出，避免盖住拇指和掌根。
        const facing = (camera.position.z - focus.z) / camera.position.distanceTo(focus)
        ctx.save()
        ctx.globalAlpha = T.MathUtils.smoothstep(facing, 0.16, 0.42)
        if (view === '左手') stringNumbers()
        const fretSize = Math.min(17, Math.max(12, h * 0.04))
        const pillH = fretSize * 1.48
        ctx.font = '700 ' + fretSize + 'px system-ui'
        let lastX = -100
        for (let f = 0; f <= 20 - capo; f++) {
          const x = f ? (fretX(capo + f) + fretX(capo + f - 1)) / 2 : fretX(capo) + 6
          const [sx, sy] = project(v(x, (player ? -1 : 1) * (29.5 - x * 0.019), 0))
          if (Math.abs(lastX - sx) < 26 || sx < 14 || sx > w - 14) continue
          const label = String(f)
          const mark = inlayFrets.includes(f + capo)
          const pillW = Math.max(pillH, ctx.measureText(label).width + fretSize * 0.85)
          // 深色半透明小胶囊衬托品位数字，避免被花房藤蔓与树枝背景干扰。
          ctx.beginPath()
          ctx.roundRect(sx - pillW / 2, sy - pillH / 2, pillW, pillH, pillH / 2)
          ctx.fillStyle = mark ? 'rgba(22, 18, 12, 0.82)' : 'rgba(8, 18, 30, 0.72)'
          ctx.fill()
          ctx.lineWidth = 1
          ctx.strokeStyle = mark ? 'rgba(255, 222, 150, 0.65)' : 'rgba(255, 244, 221, 0.28)'
          ctx.stroke()
          ctx.fillStyle = mark ? '#ffe29e' : '#f7f2e8'
          ctx.fillText(label, sx, sy + 0.5)
          lastX = sx
        }
        ctx.globalAlpha = T.MathUtils.smoothstep(facing, 0.02, 0.23)
        if (settings.anticipate && next) {
          next.fingers
            .filter((p) => p.active && !pose.fingers.some((q) => q.fret === p.fret && q.string === p.string))
            .forEach((p) => {
              const target = landing(p, capo, next)
              const [sx, sy] = project(target.setZ(2))
              // 换把和滑音时，仅标出同一根手指的去向，避免多指连线遮住弦位。
              const from = a.stops.find((s) => s.finger === p.finger)
              if (from && next.fingers.length === 1) {
                const [x, y] = project(v(from.x, from.y, 2))
                ctx.beginPath()
                ctx.moveTo(x, y)
                ctx.quadraticCurveTo((x + sx) / 2, Math.min(y, sy) - (next.link === 'slide' ? 0 : 16), sx, sy)
                ctx.setLineDash([3, 3])
                ctx.strokeStyle = '#ffedbc'
                ctx.lineWidth = 1.35
                ctx.stroke()
                ctx.setLineDash([])
              }
              marker(sx, sy, '', false, true)
            })
        }
        for (const stop of a.stops) {
          const f = pose.fingers.find((p) => p.finger === stop.finger)!
          const [x, y] = project(v(stop.x, stop.y, 2))
          if (stop.first !== stop.last) {
            const [x2, y2] = project(v(stop.x, stringY(stop.last, stop.x), 2))
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(x2, y2)
            ctx.lineWidth = 4
            ctx.strokeStyle = '#93e2d998'
            ctx.stroke()
          }
          const activeNote = sounding.find(
            (n) => n.fret === f.fret && n.string <= stop.first && n.string >= stop.last,
          )
          const [sx, sy] =
            activeNote && stop.first !== stop.last
              ? project(v(stop.x, stringY(activeNote.string, stop.x), 2))
              : [x, y]
          marker(sx, sy, String(f.finger), !!activeNote)
        }
        for (const p of sounding) {
          if (!p.fret || p.unknownFret) {
            const x = fretX(capo) - 6
            const [sx, sy] = project(v(x, stringY(p.string, x), stringZ(x)))
            marker(sx, sy, p.unknownFret ? '?' : '0', true)
          }
        }
        ctx.restore()
      }
      if (right)
        for (const { code, tip } of b.tips) {
          const [x, y] = project(tip.clone())
          marker(x, y, code.toUpperCase(), true)
        }
    }
    dirty = false
    return !!before || focus.distanceTo(home) > 0.2
  }
  return {
    draw,
    zoom: (factor: number) => {
      const offset = camera.position.clone().sub(controls.target)
      camera.position
        .copy(
          offset.setLength(
            T.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance),
          ),
        )
        .add(controls.target)
      controls.update()
    },
    dispose() {
      disposeGuitar()
      observer.disconnect()
      controls.dispose()
      const materials = new Set<T.Material>()
      scene.traverse((node) => {
        if (node instanceof T.Mesh) {
          node.geometry.dispose()
          materials.add(node.material)
        }
      })
      for (const m of materials) {
        if (m instanceof T.MeshStandardMaterial) {
          m.map?.dispose()
          m.roughnessMap?.dispose()
          m.bumpMap?.dispose()
          m.emissiveMap?.dispose()
        }
        m.dispose()
      }
      light.shadow.dispose()
      reflection.dispose()
      renderer.dispose()
    },
  }
}
