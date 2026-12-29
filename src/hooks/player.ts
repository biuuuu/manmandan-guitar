import { useEffect, useMemo, useRef, useState } from 'react'
import type { TabPageSize, TabStyle } from '../lib/notation'
import { audio } from '../lib/audio'
import { noteGate } from '../lib/listening'
import { measureRanges } from '../lib/tablature'
import { useInput } from './useInput'
import { pitch, duration, type Lesson, type Position, type Step } from '../lib/music.ts'

export type Prefs = {
  tabStyle: TabStyle
  tabCounts: boolean
  tabPageSize: TabPageSize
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
  loop: false,
  click: false,
  lead: false,
  muteNotes: false,
  realGuitar: isWebOrigin,
  volume: 78,
}
type ChordPreview = { kind: 'single' | 'down' | 'up' | 'slow'; pos: Position }
export function usePlayer(lesson: Lesson, bpm: number, prefs: Prefs, report: (s: string) => void) {
  const [preview, setPreview] = useState<ChordPreview | null>(null)
  const previewFrame = useRef(0)
  const [running, setRunning] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [laps, setLaps] = useState(0)
  const [count, setCount] = useState(0)
  const [peek, setPeek] = useState<Position | null>(null)
  const state = useRef({ index: 0, finished: false, seq: 0, lead: false })
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const { steps, division, barBeats } = lesson
  const beatsPerBar = lesson.beatsPerBar ?? 4
  const perBar = beatsPerBar * division
  // 变拍谱用真实小节边界标记重音，固定拍号课程继续沿用等长小节。
  const barStarts = useMemo(
    () =>
      barBeats ? new Set(measureRanges({ steps, division, barBeats }).map(({ start }) => start)) : undefined,
    [steps, division, barBeats],
  )
  const capo = lesson.capo ?? 0
  const gate = useRef(noteGate())
  const [completed, setCompleted] = useState(false)
  const mic = useInput((input) => {
    const i = state.current.index
    const target = steps[i]?.notes[0]
    if (!target || steps[i].rest) return
    if (!gate.current(input, pitch(target, capo).frequency)) return
    let next = i + 1
    while (steps[next]?.hold) next++
    if (next === steps.length) {
      mic.stop()
      state.current.finished = true
      setCompleted(true)
    } else jump(next)
  })
  function follow() {
    if (mic.active) {
      mic.stop()
      return
    }
    if (!steps.length) return
    pause()
    gate.current = noteGate()
    let i = state.current.finished ? 0 : state.current.index
    while (i > 0 && steps[i].hold) i--
    jump(i)
    void mic.start()
  }
  useEffect(() => {
    setCompleted(false)
  }, [lesson.id])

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
    setCompleted(false)
    setLaps(0)
    state.current.index = index
    state.current.finished = false
    setCursor(index)
    setPeek(null)
  }
  async function previewChord(notes: Position[], kind: ChordPreview['kind']) {
    pause()
    if (!notes.length || (preview?.kind === kind && kind !== 'single')) return
    setPeek(null)
    setCompleted(false)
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
  ) {
    if (technique === 'arp' || technique === 'roll') {
      const ordered = [...notes].sort((a, b) => b.string - a.string)
      audio.pluck(ordered, time, undefined, technique === 'roll' ? 0.035 : 0.025, capo)
    } else if (technique === 'strum') {
      const ordered = [...notes].sort((a, b) => b.string - a.string)
      audio.pluck(ordered, time, 'down', 0.015, capo)
    } else if (barStarts && stroke) {
      // 原谱指定了准确的扫弦范围和方向。按弦号排序后，按照谱上的全部弦发声。
      const ordered = [...notes].sort((a, b) => (stroke === 'up' ? a.string - b.string : b.string - a.string))
      audio.pluck(ordered, time, stroke, undefined, capo)
    } else if (stroke === 'up' && notes.length > 1 && notes[0].string > notes.at(-1)!.string) {
      const ordered = [...notes].filter((p) => p.string <= 4).reverse()
      audio.pluck(ordered, time, 'up', 0.018, capo)
    } else {
      audio.pluck(notes, time, stroke, undefined, capo)
    }
  }
  function sound(notes: Position[], stroke?: Step['stroke'], technique?: Step['technique']) {
    const seq = state.current.seq
    audio
      .enable()
      .then(() => {
        if (seq === state.current.seq) playStep(notes, undefined, stroke, technique)
      })
      .catch(() => report('声音未开启，请检查浏览器的声音权限。'))
  }
  function seek(index: number, listen = true) {
    pause()
    if (!steps.length) return
    const next = (index + steps.length) % steps.length
    jump(next)
    if (listen && !steps[next].hold && !steps[next].rest)
      sound(steps[next].notes, steps[next].stroke, steps[next].technique)
  }
  function explore(pos: Position) {
    pause()
    setPeek(pos)
    sound([pos])
  }
  function toggle() {
    if (running) {
      pause()
      return
    }
    if (!steps.length) return
    pause()
    const seq = ++state.current.seq
    if (state.current.finished) jump(0)
    setPeek(null)
    audio
      .enable()
      .then(() => {
        if (state.current.seq !== seq) return
        state.current.lead = prefs.lead
        setRunning(true)
      })
      .catch(() => report('声音未开启，请检查浏览器的声音权限。'))
  }

  useEffect(() => {
    if (!running || !steps.length) return
    const clock = state.current
    let i = clock.index
    let round = laps
    let beats = clock.lead ? 4 : 0
    let next = audio.now + 0.055
    let end = false
    let frame = 0
    const queue: { at: number; index: number; count: number; round: number }[] = []
    // 只提前 90 ms 排音。调整速度、暂停或切课时可以立刻取消尚未到达的音。
    function tick() {
      const now = audio.now
      if (next < now - 0.15) next = now + 0.025
      // 每拍 24 格时，一帧可以排多个时间点，否则快于刷新率的细分会被拖慢。
      while (!end && next <= now + 0.09) {
        const options = prefsRef.current
        if (beats > 0) {
          audio.click(beats === 4, next)
          queue.push({ at: next, index: i, count: beats, round })
          next += 60 / bpm
          beats--
        } else {
          if (i >= steps.length) {
            if (options.loop) {
              i = 0
              round++
            } else end = true
          }
          if (!end) {
            if (options.click && i % division === 0) audio.click(barStarts?.has(i) ?? i % perBar === 0, next)
            if (!options.muteNotes && !steps[i].hold && !steps[i].rest)
              playStep(steps[i].notes, next, steps[i].stroke, steps[i].technique)
            queue.push({ at: next, index: i++, count: 0, round })
            next += duration(bpm, division)
          }
        }
      }
      while (queue.length && queue[0].at <= now) {
        const item = queue.shift()!
        clock.index = item.index
        clock.lead = item.count > 0
        setCursor(item.index)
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
  }, [running, steps, bpm, division, perBar, barStarts, capo])
  useEffect(() => {
    function visibility() {
      if (document.hidden) pause()
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      // 离开练习页时，一并撤销未完成的音频解锁和已排队的试听。
      state.current.seq++
      cancelAnimationFrame(previewFrame.current)
      audio.stop()
    }
  }, [])
  return {
    muted: prefs.volume === 0,
    preview,
    previewChord,
    laps,
    mic,
    follow,
    completed,
    running,
    cursor,
    count,
    peek,
    seek,
    explore,
    toggle,
    pause,
    jump,
    sound,
  }
}
export type Player = ReturnType<typeof usePlayer>
