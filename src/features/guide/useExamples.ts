import { useEffect, useRef, useState } from 'react'
import { audio } from '../../lib/audio'
import { lessons, shapes, tab } from '../../lib/music'

export function useExamples() {
  const serial = useRef(0)
  const [error, setError] = useState('')
  function stop() {
    serial.current++
    audio.stop()
  }
  useEffect(() => stop, [])
  async function play(index: number, n: number) {
    stop()
    const id = serial.current
    try {
      await audio.enable({ backing: index === 3 })
      if (serial.current !== id) return
      const start = audio.now + 0.035
      if (index === 3) {
        for (let j = 0; j < 4 * (n + 1); j++) audio.click(!j, start + j / (n + 1), !!(j % (n + 1)))
        return
      }
      const example = [
        () => tab(n ? '21+50' : '20'),
        () => tab('50 30 20 10'),
        () => [],
        () => [],
        () => tab(n ? '21 23' : '20 21'),
        () => (n === 2 ? lessons[4].steps.slice(0, 8) : [{ notes: shapes[n === 0 ? 'Am' : 'C'] }]),
        () => lessons[[1, 5, 6][n]].steps,
      ][index]()
      const interval = index === 6 && n === 2 ? 0.28 : index === 5 ? 0.33 : 0.56
      example.forEach((s, i) => audio.pluck(s.notes, start + i * interval))
    } catch {
      setError('请允许浏览器播放声音后重试。')
    }
  }
  return { play, stop, error }
}
