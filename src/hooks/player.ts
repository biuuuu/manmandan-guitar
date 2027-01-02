import { articulation, legatoLinks, type LegatoLink } from '../lib/articulation.ts'
import { usePracticePoint } from './usePracticePoint'
import { practiceTempo, type LoopRange } from '../lib/practice'
import { useCallback, useLayoutEffect, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { TabDensity, TabPageSize, TabStyle } from '../lib/notation'
import { audio } from '../lib/audio'
import { ticksPerBeat } from '../lib/groove'
import { noteGate, repeatedMiss } from '../lib/listening'
import { measureBeatMap, measureRanges, scoreLengths } from '../lib/tablature'
import { useInput } from './useInput'
import { pitch, duration, type Lesson, type Position, type Step } from '../lib/music.ts'

export type Prefs = {
  tabStyle: TabStyle
  tabCounts: boolean
  tabPageSize: TabPageSize
  tabDensity: TabDensity
  loop: boolean
  click: boolean
  lead: boolean
  muteNotes: boolean
  realGuitar: boolean
  volume: number
}
const isWebOrigin = typeof location !== 'undefined' && /^https?:$/.test(location.protocol)
export const defaults: Prefs = {
  tabStyle: '入门',
  tabCounts: false,
  tabPageSize: 2,
  tabDensity: 'standard',
  loop: false,
  click: false,
  lead: false,
  muteNotes: false,
  realGuitar: isWebOrigin,
  volume: 78,
}
type ChordPreview = { kind: 'single' | 'down' | 'up' | 'slow'; pos: Position }
export function usePlayer(
  lesson: Lesson,
  bpm: number,
  prefs: Prefs,
  report: (s: string) => void,
  memoryKey?: string,
) {
  const [preview, setPreview] = useState<ChordPreview | null>(null)
  const previewFrame = useRef(0)
  const [running, setRunning] = useState(false)
  // 慢放系数只属于当前播放器，保留用户设定的基准 BPM 和每轮提速逻辑。
  const [rate, setRate] = useState(1)
  const visualClock = useRef({ at: 0, index: -1, span: 0 })
  const sampleClock = useCallback((index: number) => {
    const point = visualClock.current
    return point.index === index && point.span
      ? Math.max(0, Math.min(1, (audio.now - point.at) / point.span))
      : 0
  }, [])
  const { steps, division, barBeats, beatsPerBar: meter } = lesson
  const measures = useMemo(
    () => measureRanges({ steps, division, barBeats, beatsPerBar: meter }),
    [steps, division, barBeats, meter],
  )
  const { point, current, setCursor, setLoop } = usePracticePoint(memoryKey, measures, running)
  const cursor = Math.min(point.cursor, Math.max(0, lesson.steps.length - 1))
  const loop = point.loop && measures[point.loop.last - 1] ? point.loop : null
  const startIndex = loop ? measures[loop.first - 1].start : 0
  const stopIndex = loop ? measures[loop.last - 1].end : lesson.steps.length
  const [lapsState, setLapsState] = useState<{ key: string | undefined; value: number }>({
    key: memoryKey,
    value: 0,
  })
  const [count, setCount] = useState(0)
  const [peekState, setPeekState] = useState<{ key: string | undefined; pos: Position | null }>({
    key: memoryKey,
    pos: null,
  })
  const laps = lapsState.key === memoryKey ? lapsState.value : 0
  const peek = peekState.key === memoryKey ? peekState.pos : null
  const setLaps = useCallback((value: number) => setLapsState({ key: memoryKey, value }), [memoryKey])
  const setPeek = useCallback((pos: Position | null) => setPeekState({ key: memoryKey, pos }), [memoryKey])
  const state = useRef({
    index: cursor,
    finished: false,
    seq: 0,
    lead: false,
    demo: false,
    round: 0,
    fullLap: false,
  })
  // 切换曲目后，排音时钟和屏幕游标要一起恢复，避免播放从旧的音开始。
  useLayoutEffect(() => {
    state.current.index = current.current.cursor
    state.current.finished = false
    state.current.round = 0
    state.current.fullLap = false
  }, [memoryKey, current])
  const currentPrefs = useEffectEvent(() => prefs)
  // 按整份曲谱索引每一拍。从选段或留存的半拍恢复时也沿用原小节内的位置。
  const beatMap = useMemo(() => measureBeatMap(lesson), [lesson])
  // 变拍谱用真实小节边界标记重音，固定拍号课程继续沿用等长小节。
  const barStarts = useMemo(
    () => (barBeats ? new Set(measures.map(({ start }) => start)) : undefined),
    [measures, barBeats],
  )
  const capo = lesson.capo ?? 0
  const gate = useRef(noteGate())
  const misses = useRef(repeatedMiss())
  const [retry, setRetry] = useState(false)
  const [completedLesson, setCompletedLesson] = useState<string | null>(null)
  const completed = completedLesson === lesson.id
  const mic = useInput((input) => {
    const i = state.current.index
    const target = steps[i]?.notes[0]
    if (!target || target.unknownFret || steps[i].rest) return
    const frequency = pitch(target, capo).frequency
    if (misses.current(input, frequency)) setRetry(true)
    if (!gate.current(input, frequency)) return
    let next = i + 1
    while (steps[next]?.hold) next++
    if (next >= stopIndex && loop) {
      // 真琴跟练只等待起音，不把延音当成需要再拨的目标。
      let first = startIndex
      while (first < stopIndex && steps[first].hold) first++
      if (first < stopIndex) {
        jump(first)
        return
      }
    }
    if (next >= stopIndex) {
      mic.stop()
      state.current.finished = true
      setCompletedLesson(lesson.id)
    } else jump(next)
  })
  function follow() {
    if (mic.active) {
      mic.stop()
      return
    }
    if (!steps.length) return
    if (steps.slice(startIndex, stopIndex).some((step) => step.notes.some((note) => note.unknownFret))) {
      report('这段谱有未标明品位的拨弦，暂不能使用真琴音高识别。')
      return
    }
    pause()
    gate.current = noteGate()
    let i = state.current.finished ? startIndex : state.current.index
    while (i > startIndex && steps[i].hold) i--
    while (i < stopIndex && steps[i].hold) i++
    if (i >= stopIndex) {
      report('这段只有延音，请把起音所在的小节也选上。')
      return
    }
    jump(i)
    void mic.start()
  }

  useEffect(() => {
    audio.setVolume(prefs.volume / 100)
  }, [prefs.volume])
  useEffect(() => {
    audio.setRealGuitar(prefs.realGuitar)
  }, [prefs.realGuitar])
  function pause() {
    cancelAnimationFrame(previewFrame.current)
    setPreview(null)
    mic.stop()
    state.current.seq++
    setRunning(false)
    setCount(0)
    state.current.lead = false
    audio.stop()
  }
  function jump(index: number) {
    misses.current = repeatedMiss()
    setRetry(false)
    setCompletedLesson(null)
    setLaps(0)
    state.current.round = 0
    state.current.fullLap = false
    state.current.index = index
    state.current.finished = false
    setCursor(index)
    setPeek(null)
  }
  function chooseLoop(range: LoopRange | null) {
    pause()
    setLoop(range)
    if (range) {
      const first = measures[range.first - 1].start
      const end = measures[range.last - 1].end
      jump(cursor >= first && cursor < end ? cursor : first)
    } else jump(cursor)
  }
  async function previewChord(notes: Position[], kind: ChordPreview['kind']) {
    pause()
    if (!notes.length || (preview?.kind === kind && kind !== 'single')) return
    setPeek(null)
    setCompletedLesson(null)
    const id = state.current.seq
    try {
      await audio.enable()
      if (id !== state.current.seq || document.hidden) return
      // 单独试听比跟拍时扫得稍慢，让使用者能对照图示听清每根弦的先后。
      const step = kind === 'slow' ? 0.72 : 0.038
      const start = audio.now + 0.04
      audio.pluck(notes, start, kind === 'up' || kind === 'down' ? kind : undefined, step)
      let last = -1
      function refresh() {
        if (id !== state.current.seq) return
        const elapsed = audio.now - start
        if (elapsed >= step * (notes.length - 1) + 0.78) {
          setPreview(null)
          return
        }
        const index = Math.min(notes.length - 1, Math.floor(elapsed / step))
        if (index >= 0 && index !== last) {
          setPreview({ kind, pos: notes[index] })
          last = index
        }
        previewFrame.current = requestAnimationFrame(refresh)
      }
      refresh()
    } catch {
      report('无法播放，请检查浏览器声音权限。')
    }
  }
  function playStep(
    notes: Position[],
    time: number | undefined,
    stroke?: Step['stroke'],
    technique?: Step['technique'],
    staccato?: boolean,
    links?: LegatoLink[],
    glideSeconds?: number,
  ) {
    const attack = articulation({ notes, stroke, technique }, !!barStarts)
    audio.pluck(attack.notes, time, attack.stroke, attack.gap / rate, capo, staccato, links, glideSeconds)
  }
  function sound(
    notes: Position[],
    stroke?: Step['stroke'],
    technique?: Step['technique'],
    staccato?: boolean,
    previewNext?: { notes: Position[]; links: LegatoLink[]; delay: number },
  ) {
    const seq = state.current.seq
    audio
      .enable()
      .then(() => {
        if (seq !== state.current.seq) return
        playStep(notes, undefined, stroke, technique, staccato)
        if (previewNext) {
          audio.pluck(
            previewNext.notes,
            audio.now + previewNext.delay,
            undefined,
            0,
            capo,
            false,
            previewNext.links,
            previewNext.delay * 0.45,
          )
        }
      })
      .catch(() => report('声音未开启，请检查浏览器的声音权限。'))
  }
  function seek(index: number, listen = true) {
    pause()
    if (!steps.length) return
    const next = (index + steps.length) % steps.length
    if (loop && (next < startIndex || next >= stopIndex)) setLoop(null)
    jump(next)
    if (listen && !steps[next].hold && !steps[next].rest) {
      let after = next + 1
      while (after < steps.length && steps[after].hold) after++
      const links = after < steps.length ? legatoLinks(steps[next], steps[after]) : []
      const previewNext = links.length
        ? {
            notes: steps[after].notes.filter((p) => links.some((l) => l.string === p.string)),
            links,
            delay: Math.max(0.08, (after - next) * duration(bpm * rate, division)),
          }
        : undefined
      sound(steps[next].notes, steps[next].stroke, steps[next].technique, steps[next].staccato, previewNext)
    }
  }
  function explore(pos: Position) {
    pause()
    setPeek(pos)
    sound([pos])
  }
  function toggle() {
    if (running) pause()
    else begin(false)
  }
  function demo() {
    // “跟谱自弹”仅静音普通播放。主动听示范不会改动用户保存的偏好。
    if (running) state.current.demo = true
    else begin(true)
  }
  function begin(demo: boolean) {
    if (!steps.length) return
    pause()
    state.current.demo = demo
    const seq = ++state.current.seq
    if (state.current.finished) jump(startIndex)
    setPeek(null)
    audio
      .enable({ backing: true })
      .then(() => {
        if (state.current.seq !== seq) return
        state.current.lead = prefs.lead
        setRunning(true)
      })
      .catch(() => report('声音未开启，请检查浏览器的声音权限。'))
  }

  // 拍内读取实时参数，只有速度、谱或循环区间变化时才重排时钟。
  const scheduleStep = useEffectEvent(playStep)
  const showCursor = useEffectEvent(setCursor)
  useEffect(() => {
    if (!running || !steps.length) return
    const clock = state.current
    let i = clock.index
    let round = clock.round
    // 从中间起播的残段不算完整一遍，暂停续播时保留已经开始的整遍。
    let fullLap = clock.fullLap || i === startIndex
    let beats = clock.lead ? 4 : 0
    let next = audio.now + 0.055
    // 曲谱可能是每拍 1、2、4、6、12 或 24 格，取能容纳原谱及打击乐的公共网格。
    const grid = Math.max(division, ticksPerBeat)
    const stride = grid / division
    if (!Number.isInteger(stride)) {
      throw new Error(`不支持的每拍分格数 division=${division}（需整除或为 ${ticksPerBeat} 的倍数）`)
    }
    let part = 0
    let fermataLeft = 0
    let fermataScale = 1
    let end = false
    let frame = 0
    const queue: {
      at: number
      index: number
      count: number
      round: number
      fullLap: boolean
      scale: number
    }[] = []
    // 只提前 90 ms 排音。调整速度、暂停或切课时可以立刻取消尚未到达的音。
    function tick() {
      const now = audio.now
      if (next < now - 0.15) next = now + 0.025
      // 每拍 24 格时，一帧可以排多个时间点，否则快于刷新率的细分会被拖慢。
      while (!end && next <= now + 0.09) {
        const options = currentPrefs()
        if (beats > 0) {
          audio.click(beats === 4, next)
          queue.push({ at: next, index: i, count: beats, round, fullLap, scale: 1 })
          next += 60 / (practiceTempo(bpm, round, loop) * rate)
          beats--
        } else {
          if (i >= stopIndex) {
            if (loop || options.loop) {
              i = startIndex
              fermataLeft = 0
              if (fullLap || !loop) round++
              fullLap = true
            } else end = true
          }
          if (!end) {
            const { beat, beats: barLength } = beatMap[Math.floor(i / division)]
            const withinBeat = (i % division) * stride + part
            if (part === 0) {
              if (steps[i].fermata) {
                const len = steps[i].writtenLength
                let span = len ? scoreLengths[len] : 1
                if (!len) {
                  let k = i + 1
                  while (k < steps.length && steps[k].hold) {
                    span++
                    k++
                  }
                }
                fermataLeft = span
              }
              fermataScale = fermataLeft > 0 ? 1.65 : 1
              if (options.click && withinBeat === 0) audio.click(beat === 0, next)
              if ((clock.demo || !options.muteNotes) && !steps[i].hold && !steps[i].rest) {
                let links: LegatoLink[] = []
                let glideSeconds = 0.08
                if (i > startIndex) {
                  let prev = i - 1
                  while (prev > startIndex && steps[prev].hold) prev--
                  if (prev >= startIndex) {
                    links = legatoLinks(steps[prev], steps[i])
                    glideSeconds =
                      (i - prev) * duration(practiceTempo(bpm, round, loop) * rate, division) * 0.45
                  }
                }
                scheduleStep(
                  steps[i].notes,
                  next,
                  steps[i].stroke,
                  steps[i].technique,
                  steps[i].staccato,
                  links,
                  glideSeconds,
                )
              }
              queue.push({ at: next, index: i, count: 0, round, fullLap, scale: fermataScale })
            }
            // 休止、延音也照常走鼓点。原谱每拍 24 格时仅在偶数格排鼓。
            const slot = (withinBeat * ticksPerBeat) / grid
            if (Number.isInteger(slot)) audio.drumTick(beat, slot, barLength, false, next)
            next += duration(practiceTempo(bpm, round, loop) * rate, grid) * fermataScale
            if (++part === stride) {
              part = 0
              if (fermataLeft > 0) fermataLeft--
              i++
            }
          }
        }
      }
      while (queue.length && queue[0].at <= now) {
        const item = queue.shift()!
        clock.index = item.index
        clock.lead = item.count > 0
        clock.round = item.round
        clock.fullLap = item.fullLap
        // 只在音频真正到达这一格时更新，不把提前排程的 90ms 算入动作。
        visualClock.current = {
          at: item.at,
          index: item.index,
          span: item.count ? 0 : duration(practiceTempo(bpm, item.round, loop) * rate, division) * item.scale,
        }
        showCursor(item.index)
        setCount(item.count)
        setLaps(item.round)
      }
      if (end && now >= next) {
        clock.finished = true
        setRunning(false)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(frame)
      if (!clock.finished) audio.stop()
    }
  }, [running, steps, bpm, rate, division, beatMap, capo, loop, startIndex, stopIndex, setLaps])
  const pauseWhenHidden = useEffectEvent(pause)
  useEffect(() => {
    const clock = state.current
    function visibility() {
      if (document.hidden) pauseWhenHidden()
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      // 离开练习页时，一并撤销未完成的音频解锁和已排队的试听。
      clock.seq++
      cancelAnimationFrame(previewFrame.current)
      audio.stop()
    }
  }, [])
  return {
    measures,
    loop,
    chooseLoop,
    startIndex,
    stopIndex,
    lesson,
    sampleClock,
    rate,
    setRate,
    repeatScore: prefs.loop,
    effectiveTempo: Math.round(practiceTempo(bpm, laps, loop) * rate * 100) / 100,
    muted: prefs.volume === 0,
    preview,
    previewChord,
    laps,
    mic,
    retry,
    follow,
    completed,
    running,
    cursor,
    count,
    peek,
    seek,
    explore,
    toggle,
    demo,
    pause,
    jump,
    sound,
  }
}
export type Player = ReturnType<typeof usePlayer>
