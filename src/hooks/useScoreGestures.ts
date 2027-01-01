import { useEffect, useRef, useState, type MouseEvent, type TouchEvent } from 'react'
import type { Zoom } from '../components/mobile/PhonePlayer'

type Actions = {
  phone: boolean
  zoom: Zoom
  setZoom: (v: Zoom) => void
  barNumber: (target: EventTarget | null) => number | null
  selectRange: (a: number, b: number) => void
  focus: () => void
  blank: () => void
  pause: () => void
}
const distance = (e: TouchEvent) =>
  Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)

export function useScoreGestures({
  phone,
  zoom,
  setZoom,
  barNumber,
  selectRange,
  focus,
  blank,
  pause,
}: Actions) {
  const [anchor, setAnchor] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const touch = useRef({ x: 0, y: 0, pinch: 0, zoom, ignore: false, lastTap: 0 })
  const cancel = () => window.clearTimeout(timer.current)
  useEffect(() => cancel, [])
  function start(e: TouchEvent) {
    cancel()
    const target = e.target as Element
    if (!target.closest('.score-grid') || target.closest('.tab-chord')) return
    const state = touch.current
    if (e.touches.length === 2) {
      state.pinch = distance(e)
      state.zoom = zoom
      state.ignore = true
      return
    }
    state.ignore = false
    state.x = e.touches[0].clientX
    state.y = e.touches[0].clientY
    const n = barNumber(target)
    if (!n || anchor !== null) return
    timer.current = window.setTimeout(() => {
      state.ignore = true
      // 长按冻结游标，允许跨页选择终点；单指上下滑动依然交给浏览器。
      pause()
      setAnchor(n)
    }, 480)
  }
  function move(e: TouchEvent) {
    const s = touch.current
    if (e.touches.length === 2 && s.pinch) {
      const scale = (s.zoom * distance(e)) / s.pinch
      setZoom(scale > 1.3 ? 1.4 : scale > 1.1 ? 1.2 : 1)
    } else if (Math.hypot(e.touches[0].clientX - s.x, e.touches[0].clientY - s.y) > 8) cancel()
  }
  function end() {
    cancel()
    touch.current.pinch = 0
  }
  function intercept(e: MouseEvent) {
    if (!phone) return
    const target = e.target as Element
    if (!target.closest('.score-grid') || target.closest('.tab-chord')) return
    const state = touch.current
    const n = barNumber(target)
    if (state.ignore && e.detail) {
      state.ignore = false
    } else if (n && anchor !== null) {
      selectRange(Math.min(anchor, n), Math.max(anchor, n))
      setAnchor(null)
    } else if (!target.closest('button')) {
      if (e.timeStamp - state.lastTap < 340 && state.lastTap) {
        focus()
        state.lastTap = 0
      } else {
        blank()
        state.lastTap = e.timeStamp
      }
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  return {
    anchor,
    clear: () => setAnchor(null),
    intercept,
    handlers: phone
      ? { onTouchStart: start, onTouchMove: move, onTouchEnd: end, onTouchCancel: end }
      : undefined,
  }
}
