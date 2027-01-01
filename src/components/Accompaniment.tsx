import { toast } from '@heroui/react'
import { Drum, Volume2, VolumeX, X } from 'lucide-react'
import { MetronomeIcon } from './Art'
import { AppSlider } from './ui/AppSlider'
import { audio } from '../lib/audio'
import { clickSounds, type ClickSound } from '../lib/click'
import { defaultMix, grooveHints, grooves, type Groove } from '../lib/groove'
import { useMix, useScoreClick } from './MixContext'

function MixTitle({
  name,
  enabled,
  toggle,
  close,
}: {
  name: '打拍' | '伴奏'
  enabled: boolean
  toggle: () => void
  close?: () => void
}) {
  const title = name === '打拍' ? '随谱打拍' : '节奏伴奏'
  return (
    <div className="mix-title">
      {name === '打拍' ? <MetronomeIcon /> : <Drum />}
      <h3>{title}</h3>
      <button
        className="mix-switch"
        role="switch"
        aria-label={'开启' + title}
        aria-checked={enabled}
        onClick={toggle}
      >
        {enabled ? '已开启' : '已关闭'}
        <i />
      </button>
      {close && (
        <button className="mix-close" aria-label={'关闭' + name + '面板'} onClick={close}>
          <X />
        </button>
      )}
    </div>
  )
}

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

export function ClickChoices({ sound, select }: { sound: ClickSound; select: (sound: ClickSound) => void }) {
  return (
    <div className="sound-choices" role="group" aria-label="节拍音色">
      {clickSounds.map((name) => (
        <button key={name} type="button" aria-pressed={sound === name} onClick={() => select(name)}>
          {name}
        </button>
      ))}
    </div>
  )
}

export function BeatPanel({
  close,
  running,
  listening,
}: {
  close?: () => void
  running: boolean
  listening: boolean
}) {
  const { prefs, setPrefs, metro } = useMix()
  const { enabled, level, enable, setLevel } = useScoreClick()
  function toggle() {
    if (!enabled) return enable()
    setPrefs({ ...prefs, click: false })
    if (!running) audio.stopClicks()
  }
  function choose(sound: ClickSound) {
    enable(sound)
    // 跟练时只更新下一拍的音色，避免额外的试听拍打乱节奏或被麦克风误判。
    if (running || listening || !prefs.volume) return
    void audio.previewClicks(sound).catch(() => toast('无法试听，请检查浏览器的声音权限。'))
  }
  return (
    <section className="score-click" aria-label="打拍设置">
      <MixTitle name="打拍" enabled={enabled} toggle={toggle} close={close} />
      <ClickChoices sound={metro.sound} select={choose} />
      <p className="groove-hint">
        {!prefs.volume
          ? '总音量已静音。'
          : listening
            ? '收音时暂停试听，播放示范时生效。'
            : !enabled
              ? '选择音色或调节音量即可开启打拍。'
              : running
                ? '切换音色或调整音量，节奏保持不变。'
                : '点选音色，试听重拍和正拍。'}
      </p>
      <Level name="节拍音量" label="节拍音量" value={level} change={setLevel} />
    </section>
  )
}

export function Accompaniment({
  close,
  standalone = false,
  collapsible = false,
}: {
  close?: () => void
  standalone?: boolean
  collapsible?: boolean
}) {
  const { mix, setMix, setMetro, prefs } = useMix()
  function choose(style: Groove) {
    setMix({ style, enabled: true, backingVolume: mix.backingVolume || defaultMix.backingVolume })
    // 只有独立节拍器可以随风格切换拍号，有谱时始终按谱面原来的小节走。
    if (standalone && (style === '华尔兹' || style === '6/8 抒情')) {
      setMetro({ meter: style === '华尔兹' ? '3/4' : '6/8' })
    }
  }
  const options = (
    <>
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
    </>
  )
  return (
    <section className="backing" aria-label="节奏伴奏">
      <MixTitle
        name="伴奏"
        enabled={mix.enabled}
        toggle={() =>
          setMix({ enabled: !mix.enabled, backingVolume: mix.backingVolume || defaultMix.backingVolume })
        }
        close={close}
      />
      {collapsible ? (
        <details className="desk-backing">
          <summary>
            <span>
              {mix.style} · {mix.backingVolume}%
            </span>
            <span>音色与音量</span>
          </summary>
          {options}
        </details>
      ) : (
        options
      )}
    </section>
  )
}

export function Mixer({ close }: { close?: () => void }) {
  const { mix, setMix, prefs, setPrefs } = useMix()
  const click = useScoreClick()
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
      <Level name="节拍器" label="节拍音量" value={click.enabled ? click.level : 0} change={click.setLevel} />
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
            : !click.level
              ? '节拍已静音，调高节拍音量即可恢复。'
              : !mix.enabled
                ? '伴奏已关闭，调高伴奏音量即可开启。'
                : '总音量同时控制以上三路声音。'}
      </p>
    </section>
  )
}
