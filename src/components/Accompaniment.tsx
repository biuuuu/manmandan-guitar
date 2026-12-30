import { Drum, Volume2, VolumeX, X } from 'lucide-react'
import { AppSlider } from './ui/AppSlider'
import { defaultMix, grooveHints, grooves, type Groove } from '../lib/groove'
import { useMix } from './MixContext'

function Level({
  label,
  name,
  value,
  change,
}: {
  label: string
  name: string
  value: number
  change: (level: number) => void
}) {
  return (
    <div className="mix-level">
      <span>{name}</span>
      <AppSlider label={label} min={0} max={100} value={value} onChange={change} />
      <span>{value}%</span>
    </div>
  )
}

export function Accompaniment({ close, standalone = false }: { close?: () => void; standalone?: boolean }) {
  const { mix, setMix, setMetro, prefs } = useMix()
  function choose(style: Groove) {
    setMix({ style, enabled: true, backingVolume: mix.backingVolume || defaultMix.backingVolume })
    // 只有独立节拍器可以随风格切换拍号，有谱时始终按谱面原来的小节走。
    if (standalone && (style === '华尔兹' || style === '6/8 抒情')) {
      setMetro({ meter: style === '华尔兹' ? '3/4' : '6/8' })
    }
  }
  return (
    <section className="backing" aria-label="节奏伴奏">
      <div className="mix-title">
        <Drum />
        <h3>节奏伴奏</h3>
        <button
          className="mix-switch"
          role="switch"
          aria-label="开启节奏伴奏"
          aria-checked={mix.enabled}
          onClick={() =>
            setMix({ enabled: !mix.enabled, backingVolume: mix.backingVolume || defaultMix.backingVolume })
          }
        >
          {mix.enabled ? '已开启' : '已关闭'}
          <i />
        </button>
        {close && (
          <button className="mix-close" aria-label="关闭伴奏面板" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <div className="groove-grid" role="group" aria-label="伴奏风格">
        {grooves.map((style) => (
          <button key={style} aria-pressed={style === mix.style} onClick={() => choose(style)}>
            {style}
          </button>
        ))}
      </div>
      <p className="groove-hint">
        {!prefs.volume
          ? '总音量已静音。'
          : !mix.enabled
            ? '伴奏已关闭，点选风格即可开启。'
            : !mix.backingVolume
              ? '伴奏音量为零，向右拖动滑杆即可听到。'
              : grooveHints[mix.style]}
      </p>
      {/* 练习设置下方已有完整混音区，同一弹窗只保留一条伴奏滑杆。 */}
      {(standalone || close) && (
        <Level
          name="伴奏音量"
          label="伴奏音量"
          value={mix.backingVolume}
          change={(backingVolume) => setMix({ backingVolume, enabled: true })}
        />
      )}
    </section>
  )
}

export function Mixer({ close }: { close?: () => void }) {
  const { mix, setMix, prefs, setPrefs, metro, setMetro } = useMix()
  return (
    <section className="mixer" aria-label="混音">
      <div className="mix-title">
        <h3>音量</h3>
        <button className="mute-master" onClick={() => setPrefs({ ...prefs, volume: prefs.volume ? 0 : 78 })}>
          {prefs.volume ? <Volume2 /> : <VolumeX />}
          {prefs.volume ? '静音' : '恢复声音'}
        </button>
        {close && (
          <button className="mix-close" aria-label="关闭音量面板" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <Level
        name="吉他示范"
        label="吉他示范音量"
        value={mix.guitarVolume}
        change={(guitarVolume) => setMix({ guitarVolume })}
      />
      <Level
        name="节拍器"
        label="节拍音量"
        value={metro.clickMuted || !prefs.click ? 0 : metro.clickVolume}
        change={(clickVolume) => {
          setMetro({ clickVolume, clickMuted: false })
          if (clickVolume && !prefs.click) setPrefs({ ...prefs, click: true })
        }}
      />
      <Level
        name="节奏伴奏"
        label="伴奏音量"
        value={mix.enabled ? mix.backingVolume : 0}
        change={(backingVolume) => setMix({ backingVolume, enabled: true })}
      />
      <Level
        name="总音量"
        label="练习音量"
        value={prefs.volume}
        change={(volume) => setPrefs({ ...prefs, volume })}
      />
      <p className="groove-hint">
        {!prefs.volume
          ? '总音量已静音。'
          : !prefs.click
            ? '随谱打拍已关闭，调节节拍音量即可开启。'
            : metro.clickMuted || !metro.clickVolume
              ? '节拍已静音，调高节拍音量即可恢复。'
              : !mix.enabled
                ? '伴奏已关闭，调高伴奏音量即可开启。'
                : '总音量同时控制以上三路声音。'}
      </p>
    </section>
  )
}
