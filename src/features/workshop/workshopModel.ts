import { useEffect, useEffectEvent } from 'react'
import type { Page } from '../../app/routes'
import type { Display } from '../../components/Board'
import type { Player, Prefs } from '../../hooks/player'
import type { ShapeName } from '../../lib/music'
import type { StrumPattern } from '../../lib/repertoire'

export const chordModes = ['逐弦检查', '分解和弦', '扫弦练习', '和弦转换'] as const
export const initialStudy = {
  song: 0,
  recentSongs: [] as string[],
  savedSongs: [] as string[],
  songLayers: {} as Record<string, number>,
  layer: 0,
  done: [] as string[],
  practiceWithoutCapo: [] as string[],
  drill: 0,
  favorites: [] as ShapeName[],
  chord: 'Am' as ShapeName,
  second: 'C' as ShapeName,
  beats: 4,
  strumPattern: '上下交替' as StrumPattern,
  strumClick: true,
  chordMode: chordModes[0] as (typeof chordModes)[number],
}
export type Study = typeof initialStudy
export type StudyProps = {
  go: (page: Page) => void
  study: Study
  change: (patch: Partial<Study>) => void
  blocked: boolean
  prefs: Prefs
  setPrefs: (p: Prefs) => void
  mode: Display
  setMode: (m: Display) => void
  tempos: Record<string, number>
  saveTempo: (key: string, n: number) => void
  help: () => void
  report: (text: string) => void
  touch: () => void
  onActive: (active: boolean) => void
}
export function useActivity(player: Player, props: StudyProps) {
  const active = player.running || player.mic.status === 'live'
  const { onActive, blocked } = props
  const pause = useEffectEvent(player.pause)
  useEffect(() => {
    onActive(active)
    return () => onActive(false)
  }, [active, onActive])
  useEffect(() => {
    if (blocked) pause()
  }, [blocked])
}
