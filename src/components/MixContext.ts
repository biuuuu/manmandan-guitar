import { createContext, useContext } from 'react'
import type { Mix } from '../lib/groove'
import type { MetronomeSettings } from '../lib/rhythm'
import type { Prefs } from '../hooks/player'

// 谱面底栏通过 Portal 挂到 body，和独立节拍器、练习设置共用同一组音量。
type Controls = {
  mix: Mix
  setMix: (patch: Partial<Mix>) => void
  metro: MetronomeSettings
  setMetro: (patch: Partial<MetronomeSettings>) => void
  prefs: Prefs
  setPrefs: (prefs: Prefs) => void
}
export const MixContext = createContext<Controls | null>(null)
export function useMix() {
  const controls = useContext(MixContext)
  if (!controls) throw new Error('混音面板需要放在 MixContext 中')
  return controls
}
