import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { emptyPoint, restorePoint, type LoopRange, type PracticePoint } from '../lib/practice'
import type { measureRanges } from '../lib/tablature'

type Measures = ReturnType<typeof measureRanges>
const prefix = 'manmandan:position:v1:'
export function readPracticePoint(key: string | undefined, measures: Measures) {
  if (!key) return emptyPoint
  try {
    return restorePoint(JSON.parse(localStorage.getItem(prefix + key) ?? 'null'), measures)
  } catch {
    return emptyPoint
  }
}

// 独立存储小节范围与时间轴位置，避免原谱每秒几十次重写整个曲库和练习记录。
export function usePracticePoint(key: string | undefined, measures: Measures, running: boolean) {
  const [point, setPoint] = useState(() => readPracticePoint(key, measures))
  const current = useRef(point)
  const previous = useRef(key)
  const dirty = useRef(false)
  function update(next: PracticePoint) {
    current.current = next
    dirty.current = true
    setPoint(next)
  }
  function flush() {
    if (!dirty.current || !previous.current) return
    try {
      localStorage.setItem(prefix + previous.current, JSON.stringify(current.current))
      dirty.current = false
    } catch {
      /* 隐私模式下仍允许在本页练习。 */
    }
  }
  useLayoutEffect(() => {
    if (previous.current !== key) {
      flush()
      previous.current = key
      dirty.current = false
      current.current = readPracticePoint(key, measures)
      setPoint(current.current)
    }
  }, [key, measures])
  useEffect(() => {
    if (!key) return
    if (!running) flush()
    const interval = running ? window.setInterval(flush, 1000) : undefined
    window.addEventListener('pagehide', flush)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [key, running])
  useEffect(() => {
    if (!running) flush()
  }, [point, running])
  return {
    point,
    current,
    setCursor: (cursor: number) => update({ ...current.current, cursor }),
    setLoop: (loop: LoopRange | null) => update({ ...current.current, loop }),
  }
}
