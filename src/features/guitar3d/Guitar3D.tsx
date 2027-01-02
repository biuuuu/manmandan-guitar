import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Expand,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react'
import { left, right, loc, type Position } from '../../lib/music'
import type { Player } from '../../hooks/player'
import { fingering, keyFor, studies, type Overrides, type Pose } from './plan'
import { createStudio, views, type Settings, type View } from './scene'
import type { Moment } from './motion'
import './viewer.css'

const techniques = { arp: '琶音', strum: '扫弦', slide: '滑音', hammer: '击弦', pull: '勾弦', roll: '轮扫' }
const speeds = [0.25, 0.5, 0.75, 1]
const rightName = Object.fromEntries(['', 'a', 'm', 'i', 'p'].map((code, i) => [code, right[i]]))
function action(p: Pose) {
  const step = p.step
  if (step.rest) return '休止'
  if (step.hold) return step.stroke ? '空挥' : '延音'
  if (step.notes.some((n) => n.harmonic)) return '自然泛音'
  if (step.technique) return techniques[step.technique]
  if (step.stroke) return step.stroke === 'down' ? '下扫' : '上扫'
  if (p.link) return techniques[p.link]
  if (p.plucks.length > 4 && !p.gap) return '和弦齐响'
  if (step.notes.length > 1) return '同时拨弦'
  return step.notes[0] ? loc(step.notes[0]) : ''
}
const effectsKey = 'manmandan:3d:effects'
function readEffects() {
  try {
    const value = localStorage.getItem(effectsKey)
    if (value !== null) return value === 'on'
  } catch {
    // 隐私模式仍可按系统偏好设置本次默认值。
  }
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function readOverrides(key: string): Overrides {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, n]) => [1, 2, 3, 4].includes(Number(n)))
        .map(([k, n]) => [k, Number(n)]),
    )
  } catch {
    return {}
  }
}
function Stage({
  moment,
  capo,
  settings,
  zoom,
}: {
  moment: () => Moment
  capo: number
  settings: Settings
  zoom: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null)
  const [error, fail] = useState(false)
  const current = useRef({ moment, settings, zoom })
  useLayoutEffect(() => {
    current.current = { moment, settings, zoom }
  })
  useEffect(() => {
    const video = canvas.current!,
      badges = overlay.current!
    let studio: ReturnType<typeof createStudio> | undefined,
      frame = 0,
      last = current.current,
      visible = true,
      redraw = true
    const lost = () => {
      fail(true)
      cancelAnimationFrame(frame)
    }
    video.addEventListener('webglcontextlost', lost)
    // 模型只在可见时绘制。静止手形由场景缓存，切换视角和拖动时才重绘。
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) {
        redraw = true
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(paint)
      } else cancelAnimationFrame(frame)
    })
    function paint(now: number) {
      if (!visible) return
      try {
        studio ??= createStudio(video, badges, capo)
        const props = current.current
        if (last.zoom !== props.zoom) studio.zoom(Math.pow(0.81, props.zoom - last.zoom))
        redraw = studio.draw(props.moment(), props.settings, now, redraw || props !== last)
        last = props
        frame = requestAnimationFrame(paint)
      } catch (e) {
        console.error(e)
        lost()
      }
    }
    observer.observe(video)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      video.removeEventListener('webglcontextlost', lost)
      studio?.dispose()
    }
  }, [capo])
  return (
    <div className="g3-stage">
      <canvas ref={canvas} aria-label="可拖动旋转、双指缩放的三维吉他" />
      <canvas ref={overlay} aria-hidden />
      {error && <div role="status">当前设备无法绘制 3D 画面，请切回平面指板。</div>}
    </div>
  )
}

type Props = { player: Player; close: () => void; collapse?: () => void }
export function Guitar3D({ player, close, collapse }: Props) {
  const { lesson, rate, setRate, peek, preview } = player
  const [view, setView] = useState<View>('左手')
  const [opacity, setOpacity] = useState(0.65)
  const [effects, setEffects] = useState(readEffects)
  const [guides, setGuides] = useState(true)
  const [inset, setInset] = useState(true)
  const [anticipate, setAnticipate] = useState(true)
  const [reset, setReset] = useState(0)
  const [zoom, setZoom] = useState(0)
  const [options, setOptions] = useState(false)
  const [large, setLarge] = useState(false)
  const [study, studyName] = useState('')
  const [index, setIndex] = useState(0)
  const [moving, move] = useState(false)
  const [studyRate, changeStudyRate] = useState(0.75)
  const elapsed = useRef(0)
  const panel = useRef<HTMLDialogElement>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const sheetDrag = useRef<number | null>(null)
  const storage = 'manmandan:fingers:v1:' + lesson.id
  const [correction, correct] = useState(() => ({ storage, values: readOverrides(storage) }))
  const overrides = useMemo(
    () => (correction.storage === storage ? correction.values : readOverrides(storage)),
    [storage, correction],
  )
  const plan = useMemo(
    () => fingering(lesson.steps, overrides, !!lesson.barBeats),
    [lesson.steps, lesson.barBeats, overrides],
  )
  const demo = useMemo(() => (study ? fingering(studies[study].steps) : undefined), [study])
  const previewPosition = peek ?? preview?.pos
  const previewPose = useMemo(
    () =>
      previewPosition
        ? fingering([
            { notes: [previewPosition], chord: preview ? lesson.steps[player.cursor]?.chord : undefined },
          ]).poses[0]
        : undefined,
    [previewPosition, preview, lesson, player.cursor],
  )
  const shown = demo?.poses[index] ?? previewPose ?? plan.byTick[player.cursor] ?? plan.poses[0]
  const playing = demo ? moving : player.running
  const speed = demo ? studyRate : rate
  // 技巧库是独立、无声、可循环的手势拆解。外层播放器启动时自动回到跟谱。
  if (study && (player.running || player.mic.active || player.preview)) {
    studyName('')
    move(false)
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(frame)
  }, [])
  useEffect(() => () => setRate(1), [setRate])
  useEffect(() => {
    const dialog = panel.current!
    if (!large) {
      dialog.setAttribute('open', '')
      return
    }
    dialog.close()
    dialog.showModal()
    return () => dialog.close()
  }, [large])
  // 点设置面板外区域即可收起，但保留点击「显示与指号」按钮自身的开关行为。
  useEffect(() => {
    if (!options) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target
      if (target instanceof Element && target.closest('.g3-options, .g3-settings-btn')) return
      setOptions(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [options])
  useEffect(() => {
    if (!moving || !demo) return
    let last = performance.now(),
      frame = 0
    function tick(now: number) {
      elapsed.current += (Math.min(now - last, 80) * studyRate) / 920
      last = now
      if (elapsed.current >= 1) {
        elapsed.current %= 1
        setIndex((i) => (i + 1) % demo!.poses.length)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [moving, demo, studyRate])
  function selectStudy(name: string) {
    player.pause()
    studyName(name)
    setOptions(false)
    setIndex(0)
    elapsed.current = 0
    move(!!name)
    setView(studies[name]?.right ? '右手' : '左手')
    setReset((n) => n + 1)
  }
  function step(direction: number) {
    if (demo) {
      move(false)
      elapsed.current = 0
      setIndex((index + direction + demo.poses.length) % demo.poses.length)
      return
    }
    const { startIndex, stopIndex } = player
    const next = direction > 0 ? shown.end : shown.start - 1
    const target = next >= stopIndex ? startIndex : next < startIndex ? stopIndex - 1 : next
    player.seek(Math.max(startIndex, plan.byTick[target]?.start ?? startIndex))
  }
  const next = demo
    ? demo.poses[(index + 1) % demo.poses.length]
    : previewPose
      ? undefined
      : shown.end < player.stopIndex
        ? plan.byTick[shown.end]
        : player.loop || player.repeatScore
          ? plan.byTick[player.startIndex]
          : undefined
  function moment(): Moment {
    const length = shown.end - shown.start
    // 按音频格的相位采样，不另启一条跟练时钟。慢速播放连同手势的准备时间一起放慢。
    const fraction = demo
      ? elapsed.current
      : previewPose || player.count
        ? 0
        : (player.cursor - shown.start + (playing ? player.sampleClock(player.cursor) : 0)) / length
    const duration = demo ? 0.92 : (length * 60 * rate) / player.effectiveTempo / lesson.division
    return {
      pose: shown,
      next,
      phase: fraction,
      seconds: duration * fraction,
      duration,
      playing: demo ? moving || fraction > 0 : playing && !player.count,
    }
  }
  function changeFinger(note: Position, number: number) {
    const id = keyFor(shown.start, note)
    const values = { ...overrides }
    if (!number) delete values[id]
    else values[id] = number
    correct({ storage, values })
    try {
      localStorage.setItem(storage, JSON.stringify(values))
    } catch {
      /* 仅本次生效 */
    }
  }
  const editable =
    !demo &&
    !previewPose &&
    !shown.step.rest &&
    shown.step.notes.filter((p) => p.fret && !p.unknownFret && !p.harmonic)
  const transparency = Math.round(100 * (1 - opacity))
  const caption = study || (player.count ? '预备 · ' + player.count : action(shown))
  const label = large ? '退出全屏' : '放大 3D 指法'
  const held = shown.fingers
    .filter((f) => !f.active)
    .map((f) => left[f.finger])
    .join('、')
  const finger = shown.fingers.find((f) => f.active)?.finger
  const plucks = [...new Set(shown.plucks.map((p) => p.code))]
  const instruction = study
    ? studies[study].guide
    : shown.partial
      ? '指法信息不全，仅演示可确定位置'
      : shown.plucks.length > 4 && !shown.gap
        ? '建议快速下扫'
        : shown.link
          ? plucks.length
            ? '左手连奏，右手只拨 ' + shown.plucks.map((p) => p.string).join('、') + ' 弦'
            : '左手连奏，右手不再拨弦'
          : held
            ? '留指 · ' + held
            : !shown.step.stroke && plucks.length === 1
              ? [
                  finger ? '左手' + left[finger] : '',
                  '右手' + rightName[plucks[0]] + ' ' + plucks[0].toUpperCase(),
                ]
                  .filter(Boolean)
                  .join('，')
              : !shown.step.stroke && plucks.length
                ? '右手 ' + plucks.join(' + ').toUpperCase()
                : ''
  const notesText = shown.step.notes.map(loc).join('、')
  return (
    <dialog
      ref={panel}
      className="g3"
      data-wide={large}
      role={large ? 'dialog' : 'region'}
      aria-label="3D 指法"
      onCancel={(e) => {
        e.preventDefault()
        if (options) setOptions(false)
        else setLarge(false)
      }}
    >
      <div className="g3-top">
        <div className="g3-views" role="group" aria-label="观察视角">
          {views.map((name) => (
            <button
              key={name}
              onClick={() => {
                setView(name)
                setReset((n) => n + 1)
              }}
              aria-pressed={view === name}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          className="g3-settings-btn"
          title="显示与指号"
          aria-label="显示与指号"
          aria-expanded={options}
          onClick={() => setOptions(!options)}
        >
          <Settings2 />
          <span>显示</span>
        </button>
        <button className="g3-icon" title={label} aria-label={label} onClick={() => setLarge(!large)}>
          {large ? <Minimize2 /> : <Expand />}
        </button>
        <button className="g3-back" onClick={close} aria-label="返回平面指板">
          <X />
          <span>平面指板</span>
        </button>
        {collapse && !large && (
          <button className="text-action g3-collapse" aria-expanded onClick={collapse}>
            收起指板
          </button>
        )}
      </div>
      <div className="g3-space">
        <Stage
          moment={moment}
          settings={{ view, opacity, guides, anticipate, inset, reset, effects: effects && playing }}
          zoom={zoom}
          capo={study ? 0 : (lesson.capo ?? 0)}
        />
        {options && (
          <>
            <div className="g3-options-scrim" aria-hidden />
            <div ref={optionsRef} className="g3-options" role="dialog" aria-label="显示与指号设置">
              <div
                className="g3-options-head"
                onPointerDown={(e) => {
                  if ((e.target as Element).closest('button')) return
                  sheetDrag.current = e.clientY
                  e.currentTarget.setPointerCapture(e.pointerId)
                }}
                onPointerMove={(e) => {
                  if (sheetDrag.current !== null && optionsRef.current)
                    optionsRef.current.style.translate =
                      '0 ' + Math.max(0, e.clientY - sheetDrag.current) + 'px'
                }}
                onPointerUp={(e) => {
                  if (sheetDrag.current !== null && e.clientY - sheetDrag.current > 48) setOptions(false)
                  sheetDrag.current = null
                  if (optionsRef.current) optionsRef.current.style.translate = ''
                }}
                onPointerCancel={() => {
                  sheetDrag.current = null
                  if (optionsRef.current) optionsRef.current.style.translate = ''
                }}
              >
                <span className="g3-sheet-grip" aria-hidden />
                <strong>显示与指号</strong>
                <button className="g3-options-done" onClick={() => setOptions(false)}>
                  完成
                </button>
              </div>
              <div className="g3-options-body">
                <div className="g3-key">
                  <span>当前音</span>
                  <span>留指</span>
                  <span>下一步</span>
                </div>
                <div className="g3-slider-row">
                  <div className="g3-slider-head">
                    <span>手掌透明度</span>
                    <em>{transparency}%</em>
                  </div>
                  <input
                    type="range"
                    aria-label="手掌透明度"
                    min="0"
                    max="100"
                    value={transparency}
                    style={{ '--pct': transparency + '%' } as React.CSSProperties}
                    onChange={(e) => setOpacity(1 - Number(e.target.value) / 100)}
                  />
                </div>
                <div className="g3-switches">
                  <label className="g3-switch-row">
                    <span>弹奏特效</span>
                    <input
                      type="checkbox"
                      checked={effects}
                      onChange={(e) => {
                        const on = e.target.checked
                        setEffects(on)
                        try {
                          localStorage.setItem(effectsKey, on ? 'on' : 'off')
                        } catch {
                          // 存储不可用时，开关仍在当前页面生效。
                        }
                      }}
                    />
                  </label>
                  <label className="g3-switch-row">
                    <span>指号和品位</span>
                    <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
                  </label>
                  <label className="g3-switch-row">
                    <span>下一步预告</span>
                    <input
                      type="checkbox"
                      checked={anticipate}
                      onChange={(e) => setAnticipate(e.target.checked)}
                    />
                  </label>
                  {view === '左手' && (
                    <label className="g3-switch-row g3-inset">
                      <span>右手小窗</span>
                      <input type="checkbox" checked={inset} onChange={(e) => setInset(e.target.checked)} />
                    </label>
                  )}
                </div>
                {editable && editable.length > 0 && (
                  <div className="g3-fingering-group">
                    <span className="g3-group-title">当前音左手指号</span>
                    {editable.map((p) => (
                      <label key={p.string} className="g3-select-row">
                        <span>{loc(p)}</span>
                        <select
                          aria-label={loc(p) + '的左手指号'}
                          value={overrides[keyFor(shown.start, p)] ?? 0}
                          onChange={(e) => changeFinger(p, Number(e.target.value))}
                        >
                          <option value={0}>默认指法</option>
                          {left.slice(1).map((name, i) => (
                            <option key={i} value={i + 1}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
        <div className="g3-camera">
          <button title="拉近" aria-label="拉近镜头" onClick={() => setZoom((x) => x + 1)}>
            <Plus />
          </button>
          <button title="拉远" aria-label="拉远镜头" onClick={() => setZoom((x) => x - 1)}>
            <Minus />
          </button>
          <button title="复位" aria-label="复位镜头" onClick={() => setReset((n) => n + 1)}>
            <RotateCcw />
          </button>
        </div>
      </div>
      <div className="g3-explain">
        {shown.chord && <strong>{shown.chord}</strong>}
        <b title={notesText}>{caption}</b>
        <span>{instruction}</span>
        {shown.fingers.some((p) => p.suggested) && !study && <small>建议指法</small>}
        {next && anticipate && !study && (
          <span className="g3-next">
            下一步　{next.chord !== shown.chord && next.chord ? next.chord + ' · ' : ''}
            {action(next)}
          </span>
        )}
      </div>
      <div className="g3-controls">
        <label className="g3-study">
          <span>技巧拆解</span>
          <select aria-label="技巧示范" value={study} onChange={(e) => selectStudy(e.target.value)}>
            <option value="">跟随曲谱</option>
            <optgroup label="技巧拆解 · 静音循环">
              {Object.keys(studies).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className="g3-steps">
          <button aria-label="3D 上一个音" onClick={() => step(-1)}>
            <SkipBack />
          </button>
          <button
            className="g3-play"
            aria-label={playing ? '暂停演示' : '播放演示'}
            onClick={() => (demo ? move(!moving) : player.toggle())}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <button aria-label="3D 下一个音" onClick={() => step(1)}>
            <SkipForward />
          </button>
        </div>
        <select
          aria-label="演示倍速"
          value={speed}
          onChange={(e) => (demo ? changeStudyRate(Number(e.target.value)) : setRate(Number(e.target.value)))}
        >
          {speeds.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </div>
    </dialog>
  )
}
