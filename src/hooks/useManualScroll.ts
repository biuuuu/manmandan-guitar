import { useEffect, useState } from 'react'

// 仅以用户的滚动手势暂停跟随。自动定位、切换横竖屏和页面重排也会产生 scroll 事件。
export function useManualScroll(playing: boolean) {
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (!playing) return
    const canScrollScore = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('.bubble, .g3, [role="dialog"], [role="listbox"]')
      )
        return false
      const surface = document.querySelector('.score-workspace.expanded') ?? document.documentElement
      return surface.scrollHeight > surface.clientHeight
    }
    let startY = 0
    const start = (e: TouchEvent) => {
      startY = e.touches[0].clientY
    }
    const move = (e: TouchEvent) => {
      if (e.touches.length === 1 && Math.abs(e.touches[0].clientY - startY) > 6 && canScrollScore(e))
        setManual(true)
    }
    const wheel = (e: WheelEvent) => {
      if (e.deltaY && !e.ctrlKey && canScrollScore(e)) setManual(true)
    }
    const key = (e: KeyboardEvent) => {
      if (
        !e.defaultPrevented &&
        ['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key) &&
        canScrollScore(e)
      )
        setManual(true)
    }
    const scrollbar = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const el = e.target
      if (
        e.clientX >= document.documentElement.clientWidth ||
        (el instanceof HTMLElement && el.matches('.score-workspace.expanded') && e.offsetX >= el.clientWidth)
      )
        setManual(true)
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: true })
    window.addEventListener('wheel', wheel, { passive: true })
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', scrollbar)
    return () => {
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchmove', move)
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', scrollbar)
      // 暂停后再次点播放，恢复默认跟随。
      setManual(false)
    }
  }, [playing])
  return { manual, resume: () => setManual(false) }
}
