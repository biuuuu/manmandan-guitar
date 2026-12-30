import { useCallback, useRef, useState, useEffect, type ReactNode, type CSSProperties } from 'react'
import {
  CircleHelp,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Music4,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { clampBpm, loc, pitch, strings, type Lesson } from '../lib/music'
import { type Player, type Prefs } from '../hooks/player'
import { MetronomeIcon } from './Art'
import { RhythmicTab, ScoreModes } from './RhythmicTab'
import { AppSlider } from './ui/AppSlider'
import { AppTooltip, type TooltipTarget } from './ui/AppTooltip'
import { tabStyleFor } from '../lib/notation'

type ScoreProps = {
  extra?: ReactNode
  transportAbove?: boolean
  lesson: Lesson
  advance?: (direction: number) => void
  player: Player
  tempo: number
  setTempo: (n: number) => void
  help: () => void
  prefs: Prefs
  setPrefs: (p: Prefs) => void
}

export function Score({
  lesson,
  player,
  tempo,
  setTempo,
  help,
  prefs,
  setPrefs,
  advance,
  extra,
  transportAbove = false,
}: ScoreProps) {
  const { running, cursor, count, seek, toggle, peek } = player
  const [popup, setPopup] = useState<'bpm' | 'volume' | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [zoom, setZoom] = useState<1 | 1.2 | 1.4>(1.2)
  const [cardWidth, setCardWidth] = useState(0)
  // 播放器会随谱页长度变换位置。歌词开关放在外层，避免翻页时重新开启。
  const [showLyrics, setShowLyrics] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setPopup(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"], [data-chord-preview]')) return
      if (popup) setPopup(null)
      else setExpanded(false)
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [popup])
  useEffect(() => {
    if (!expanded) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const el = cardRef.current
    const update = () => {
      if (el) {
        const cs = getComputedStyle(el)
        setCardWidth(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))
      }
    }
    update()
    const observer = new ResizeObserver(update)
    if (el) observer.observe(el)
    return () => {
      observer.disconnect()
      document.body.style.overflow = prev
    }
  }, [expanded])
  const wideExpanded = expanded && cardWidth > 0 && cardWidth / zoom >= 1020
  const speed = (n: number) => setTempo(clampBpm(n))
  const style = tabStyleFor(lesson, prefs.tabStyle)
  const tab =
    style === '入门' && !lesson.barBeats ? (
      <Tablature lesson={lesson} cursor={cursor} peek={peek} seek={seek} />
    ) : (
      <RhythmicTab
        lesson={lesson}
        cursor={cursor}
        peek={peek}
        seek={seek}
        prefs={prefs}
        setPrefs={setPrefs}
        showLyrics={showLyrics}
        onShowLyrics={setShowLyrics}
        wideExpanded={wideExpanded}
      />
    )
  return (
    <>
      {expanded && <div aria-hidden className="score-backdrop" onClick={() => setExpanded(false)} />}
      <section
        ref={cardRef}
        className={'card score-card' + (expanded ? ' expanded' : '') + (wideExpanded ? ' wide-expanded' : '')}
        data-notation={style}
        style={expanded ? ({ '--score-zoom': zoom } as CSSProperties) : undefined}
      >
        <div className="card-heading">
          <div className="score-title">
            <h2>
              <Music4 />
              六线谱
              {style === '入门' &&
                !lesson.barBeats &&
                lesson.steps.length % ((lesson.beatsPerBar ?? 4) * lesson.division) === 0 && (
                  <span className="meter">{lesson.beatsPerBar ?? 4}/4</span>
                )}
              {!!lesson.capo && <span className="meter capo-pill">夹第 {lesson.capo} 品</span>}
            </h2>
            <ScoreModes lesson={lesson} prefs={prefs} setPrefs={setPrefs} />
          </div>
          {extra}
          <div className="score-actions">
            {expanded && (
              <div className="score-zoom" role="group" aria-label="放大倍数">
                {([1, 1.2, 1.4] as const).map((level) => (
                  <button key={level} aria-pressed={zoom === level} onClick={() => setZoom(level)}>
                    {Math.round(level * 100)}%
                  </button>
                ))}
              </div>
            )}
            <button
              className="help"
              aria-label={expanded ? '退出放大' : '放大线谱'}
              aria-pressed={expanded}
              title={expanded ? '退出放大（Esc）' : '放大线谱'}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
              <span>{expanded ? '退出放大' : '放大'}</span>
            </button>
            <button className="help" aria-label="怎么看谱" onClick={help}>
              <CircleHelp />
              <span>怎么看谱</span>
            </button>
          </div>
        </div>
        {!transportAbove && tab}
        <div className="transport" ref={ref}>
          <div className="speed-block">
            <div className="stepper">
              <button aria-label="减慢 5 BPM" onClick={() => speed(tempo - 5)} disabled={tempo <= 30}>
                <Minus />
              </button>
              <button
                className="bpm"
                aria-label="调节速度"
                title="调节速度"
                onClick={() => setPopup(popup === 'bpm' ? null : 'bpm')}
              >
                {tempo} <span>BPM</span>
              </button>
              <button aria-label="加快 5 BPM" onClick={() => speed(tempo + 5)} disabled={tempo >= 140}>
                <Plus />
              </button>
            </div>
            {popup === 'bpm' && (
              <div className="bubble">
                <div className="flex flex-col gap-2.5 text-[14px] font-medium">
                  <span>每分钟 {tempo} 拍</span>
                  <AppSlider label="速度" min={30} max={140} value={tempo} onChange={speed} />
                </div>
                <button className="text-action" onClick={() => speed(lesson.tempo)}>
                  恢复本课速度
                </button>
              </div>
            )}
          </div>
          <div className="center-controls">
            <button
              className="skip"
              title="上一个音（←）"
              aria-label="上一个音"
              onClick={() => (advance ? advance(-1) : seek(cursor - 1))}
            >
              <SkipBack />
            </button>
            <button
              className="play"
              title={running ? '暂停（空格）' : '播放（空格）'}
              aria-label={running ? '暂停' : '播放'}
              onClick={toggle}
            >
              {count ? <strong>{count}</strong> : running ? <Pause /> : <Play />}
            </button>
            <button
              className="skip"
              title="下一个音（→）"
              aria-label="下一个音"
              onClick={() => (advance ? advance(1) : seek(cursor + 1))}
            >
              <SkipForward />
            </button>
          </div>
          <div className="sound-controls">
            <button
              className="tool"
              aria-label="循环播放"
              title="循环播放"
              aria-pressed={prefs.loop}
              onClick={() => setPrefs({ ...prefs, loop: !prefs.loop })}
            >
              <Repeat />
            </button>
            <button
              className="tool"
              title="随谱打拍"
              aria-label="随谱打拍"
              aria-pressed={prefs.click}
              onClick={() => setPrefs({ ...prefs, click: !prefs.click })}
            >
              <MetronomeIcon />
            </button>
            <button
              className="tool"
              title="音量"
              aria-label="音量"
              aria-expanded={popup === 'volume'}
              onClick={() => setPopup(popup === 'volume' ? null : 'volume')}
            >
              {prefs.volume ? <Volume2 /> : <VolumeX />}
            </button>
            {popup === 'volume' && (
              <div className="bubble">
                <div className="flex flex-col gap-2.5 text-[14px] font-medium">
                  <span>音量 {prefs.volume}%</span>
                  <AppSlider
                    label="练习音量"
                    min={0}
                    max={100}
                    value={prefs.volume}
                    onChange={(volume) => setPrefs({ ...prefs, volume })}
                  />
                </div>
                <button
                  className="text-action"
                  onClick={() => setPrefs({ ...prefs, volume: prefs.volume ? 0 : 78 })}
                >
                  {prefs.volume ? '静音' : '恢复声音'}
                </button>
              </div>
            )}
          </div>
        </div>
        {transportAbove && tab}
      </section>
    </>
  )
}

// 同一份步骤驱动六根谱线与指板。唱名练习按真实音数分组，末组不足四拍时不补空音。
export function Tablature({
  lesson,
  cursor,
  peek,
  seek,
  syllables = false,
}: {
  lesson: Lesson
  syllables?: boolean
} & Pick<Player, 'cursor' | 'peek' | 'seek'>) {
  const division = lesson.division,
    beatsPerBar = lesson.beatsPerBar ?? 4,
    len = division * beatsPerBar
  const bars = Math.ceil(lesson.steps.length / len)
  const hasLyrics = lesson.steps.some((s) => !!s.lyric) || !!lesson.vocalLyrics?.length
  const [tip, setTip] = useState<TooltipTarget | null>(null)
  const dismissTip = useCallback(() => setTip(null), [])
  return (
    <>
      <div
        className={
          'score-grid' +
          (lesson.steps.length > 8 ? ' long' : '') +
          (len >= 16 ? ' dense' : '') +
          (hasLyrics ? ' with-lyrics' : '') +
          (lesson.steps[0].chord ? ' with-chord' : '')
        }
      >
        {Array.from({ length: bars }, (_, bar) => (
          <div className="bar" key={bar} style={{ flex: Math.min(len, lesson.steps.length - bar * len) }}>
            <div className="tab-label" aria-hidden="true">
              <span>T</span>
              <span>A</span>
              <span>B</span>
            </div>
            <div className="staff">
              <div className="lines">
                {strings.map((s) => (
                  <i key={s} />
                ))}
              </div>
              {lesson.steps.slice(bar * len, (bar + 1) * len).map((step, j) => {
                const i = bar * len + j
                const playing = cursor === i && !peek
                const tipTitle = step.rest
                  ? '休止'
                  : step.hold
                    ? '延音 · 不再拨弦'
                    : ((step.chordLabel ?? step.chord) ? (step.chordLabel ?? step.chord) + ' · ' : '') +
                      step.notes.map(loc).join(' + ')
                const tipMeta =
                  (step.lyric ? '「' + step.lyric + '」' : '') +
                    (syllables ? (step.lyric ? ' · ' : '') + pitch(step.notes[0]).syllable : '') || undefined
                return (
                  <button
                    key={i}
                    data-beat={i + 1}
                    className={'beat' + (playing ? ' selected' : '')}
                    aria-pressed={playing}
                    aria-label={
                      step.rest
                        ? '休止'
                        : step.hold
                          ? '延音，不再拨弦'
                          : '第 ' +
                            (i + 1) +
                            ' 个音，' +
                            step.notes.map(loc).join(' 同时拨 ') +
                            (step.lyric ? '，歌词：' + step.lyric : '') +
                            (syllables ? '，' + pitch(step.notes[0]).syllable : '')
                    }
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'touch')
                        setTip({ el: e.currentTarget, title: tipTitle, meta: tipMeta })
                    }}
                    onPointerLeave={dismissTip}
                    onFocus={(e) => setTip({ el: e.currentTarget, title: tipTitle, meta: tipMeta })}
                    onBlur={dismissTip}
                    onClick={() => seek(i)}
                  >
                    {(step.chordLabel ?? step.chord) && j === 0 && (
                      <b className="chord-name">{step.chordLabel ?? step.chord}</b>
                    )}
                    {step.section && <b className="tab-section">{step.section}</b>}
                    {step.fermata && (
                      <span className="tab-fermata" title="延长音">
                        𝄐
                      </span>
                    )}
                    {step.technique === 'slide' && (
                      <span className="tab-tech slide" title="滑音">
                        sl.
                      </span>
                    )}
                    {step.technique === 'hammer' && (
                      <span className="tab-tech hammer" title="击弦">
                        H
                      </span>
                    )}
                    {step.technique === 'arp' && (
                      <span className="tab-tech arp" title="琶音（自低向高）">
                        ⇪
                      </span>
                    )}
                    {step.technique === 'strum' && (
                      <span className="tab-tech strum" title="AM 技巧 / 扫弦">
                        *↑
                      </span>
                    )}
                    <span className="beat-band" />
                    {step.rest ? (
                      <span className="tab-rest" aria-hidden>
                        <svg className="tab-rest-svg" viewBox="0 0 14 28">
                          <path
                            d="M5 3 L10 9 L5 14 L10 20 C8 19 6 19 5 21 C4 23 6 25 8 26"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    ) : step.stroke && step.technique !== 'strum' ? (
                      <span className={'tab-stroke-cell' + (step.stroke === 'up' ? ' up' : '')} aria-hidden>
                        {step.hold ? '–' : step.technique === 'arp' ? '⇪' : step.stroke === 'up' ? '↓' : '↑'}
                      </span>
                    ) : (
                      (step.hold ? step.notes.slice(0, 1) : step.notes).map((p) => (
                        <span
                          key={p.string}
                          className="tab-number"
                          style={{ '--string': p.string } as CSSProperties}
                        >
                          {step.hold ? '–' : p.fret}
                        </span>
                      ))
                    )}
                    <span className={'beat-label' + (division === 4 && j % 2 ? ' sub' : '')}>
                      {syllables
                        ? pitch(step.notes[0]).syllable
                        : division === 4
                          ? ['' + (Math.floor(j / 4) + 1), 'e', '&', 'a'][j % 4]
                          : j % division
                            ? '&'
                            : j / division + 1}
                    </span>
                    {step.lyric && (
                      <span className="tab-lyric" aria-hidden>
                        {step.lyric}
                      </span>
                    )}
                  </button>
                )
              })}
              {lesson.vocalLyrics &&
                (() => {
                  const barItems = lesson.vocalLyrics.filter((v) => v.bar === bar)
                  if (!barItems.length) return null
                  return (
                    <div className="vocal-row" aria-hidden>
                      {barItems.map((item, k) => {
                        const nextAt = k + 1 < barItems.length ? barItems[k + 1].at : len
                        const active = !peek && cursor >= bar * len + item.at && cursor < bar * len + nextAt
                        return (
                          <span
                            key={`${item.at}-${k}`}
                            className={'tab-lyric vocal-lyric' + (active ? ' counting' : '')}
                            style={{ left: ((item.at + 0.5) * 100) / len + '%' }}
                          >
                            {item.text}
                          </span>
                        )
                      })}
                    </div>
                  )
                })()}
            </div>
          </div>
        ))}
      </div>
      <AppTooltip target={tip} onDismiss={dismissTip} />
    </>
  )
}
