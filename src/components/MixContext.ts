import { createContext, useContext } from 'react'
import type { Mix } from '../lib/groove'
import { defaultMetronome, type MetronomeSettings } from '../lib/rhythm'
import type { ClickSound } from '../lib/click'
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

// 练习室只单独保存“是否随谱打拍”。音色、音量和静音状态与独立节拍器共用。
export function useScoreClick() {
  const { prefs, setPrefs, metro, setMetro } = useMix()
  const level = metro.clickMuted ? 0 : metro.clickVolume
  function enable(sound: ClickSound = metro.sound) {
    setMetro({ sound, clickMuted: false, clickVolume: metro.clickVolume || defaultMetronome.clickVolume })
    if (!prefs.click) setPrefs({ ...prefs, click: true })
  }
  function setLevel(clickVolume: number) {
    setMetro({ clickVolume, clickMuted: false })
    if (clickVolume && !prefs.click) setPrefs({ ...prefs, click: true })
  }
  return { enabled: prefs.click && level > 0, level, enable, setLevel }
}
