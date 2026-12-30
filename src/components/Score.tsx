import { createPortal } from 'react-dom'
import { Accompaniment, Mixer } from './Accompaniment'
import { useMix } from './MixContext'
import { LoopPanel } from './LoopPanel'
import { useCallback, useRef, useState, useEffect, type ReactNode, type CSSProperties } from 'react'
import {
  CircleHelp,
  Drum,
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
  board?: ReactNode
  firstBar?: number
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
  board,
  firstBar = 1,
}: ScoreProps) {
  const { running, cursor, count, seek, toggle, peek } = player
  const { mix } = useMix()
  const [popup, setPopup] = useState<'bpm' | 'volume' | 'loop' | 'backing' | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [zoom, setZoom] = useState<1 | 1.2 | 1.4>(1.2)
  const [cardWidth, setCardWidth] = useState(0)
  // 播放器会随谱页长度变换位置。歌词开关放在外层，避免翻页时重新开启。
  const [showLyrics, setShowLyrics] = useState(true)
  const { loop, measures, chooseLoop, startIndex, stopIndex } = player
  const rangeLabel = loop
    ? loop.first === loop.last
      ? '第 ' + loop.first + ' 小节'
      : loop.first + '–' + loop.last + ' 小节'
    : ''
  const lastBar =
    firstBar +
    (lesson.barBeats?.length ??
      Math.ceil(lesson.steps.length / ((lesson.beatsPerBar ?? 4) * lesson.division))) -
    1
  const drag = useRef<number | null>(null)
  const dragEnded = useRef(false)
  const barNumber = (target: EventTarget | null) => {
    const bar = target instanceof Element ? target.closest('.bar') : null
    if (!bar || !cardRef.current?.contains(bar)) return null
    return firstBar + [...cardRef.current.querySelectorAll('.score-grid .bar')].indexOf(bar)
  }
  // 鼠标跨小节拖动时吸附到小节线。手机仍可纵向滚谱，通过循环面板精确选段。
  const selectRange = (first: number, last: number) => {
    chooseLoop({
      first,
      last,
      every: loop?.every ?? 0,
      increment: loop?.increment ?? 5,
      ceiling: loop?.ceiling ?? Math.min(140, tempo + 30),
    })
  }
  function stepBy(delta: number) {
    if (advance) return advance(delta)
    const span = stopIndex - startIndex
    if (span) seek(startIndex + ((cursor - startIndex + delta + span) % span))
  }
  const ref = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      const target = e.target as Element | null
      if (ref.current?.contains(target) || target?.closest('[data-slot="select-popover"], [role="listbox"]'))
        return
      setPopup(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (expanded && e.key === 'Tab' && !document.querySelector('[role="dialog"]')) {
        const controls = [cardRef.current, ref.current].flatMap((el) =>
          el
            ? [...el.querySelectorAll<HTMLElement>('button:not(:disabled),select,input')].filter(
                (b) => b.offsetWidth,
              )
            : [],
        )
        const index = controls.indexOf(document.activeElement as HTMLElement)
        if (controls.length) {
          e.preventDefault()
          controls[(index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length].focus()
        }
      }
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
  }, [popup, expanded])
  useEffect(() => {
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
    return () => observer.disconnect()
  }, [expanded])
  useEffect(() => {
    if (!expanded) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [expanded])
  useEffect(() => {
    const root = cardRef.current
    if (!root) return
    root.querySelectorAll('.score-grid .bar').forEach((bar, i) => {
      const n = firstBar + i
      bar.classList.toggle('loop-selected', !!loop && n >= loop.first && n <= loop.last)
      bar.classList.toggle('loop-muted', !!loop && (n < loop.first || n > loop.last))
    })
  }, [firstBar, loop, lesson, prefs.tabStyle, expanded, cardWidth, zoom])
  useEffect(() => {
    // 多行谱只在当前小节离开可见区域时翻动，不干扰用户手动看谱。
    if (!running && !player.mic.active) return
    const bar = cardRef.current?.querySelector<HTMLElement>('.beat.selected')?.closest('.bar')
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    if (rect.bottom > window.innerHeight - 105 || rect.top < 65)
      bar.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, [cursor, running, player.mic.active, firstBar])
  const wideExpanded = cardWidth > 0 && (expanded ? cardWidth / zoom : cardWidth) >= 1020
  const speed = (n: number) => setTempo(clampBpm(n))
  const style = tabStyleFor(lesson, prefs.tabStyle)
  // 短课的循环范围放在谱面工具行，避免开启循环后把最下方琴弦挤到底栏后面。
  const inlineRange = !extra && !expanded
  const rangeStatus = loop && (
    <div className="range-status" title={'循环 ' + rangeLabel}>
      <Repeat />
      <span className="range-full">
        循环 {rangeLabel}
        {loop.every > 0 && ' · 每 ' + loop.every + ' 遍加 ' + loop.increment + ' BPM'}
      </span>
      <span className="range-short">
        {loop.first}
        {loop.last !== loop.first && '–' + loop.last}
      </span>
    </div>
  )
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
        onPointerDown={(e) => {
          dragEnded.current = false
          drag.current = e.pointerType === 'mouse' && e.button === 0 ? barNumber(e.target) : null
        }}
        onPointerUp={(e) => {
          const to = barNumber(e.target),
            from = drag.current
          drag.current = null
          if (to !== null && from !== null && to !== from) {
            dragEnded.current = true
            selectRange(Math.min(to, from), Math.max(to, from))
          }
        }}
        onClickCapture={(e) => {
          if (dragEnded.current) {
            dragEnded.current = false
            if (e.detail) {
              e.preventDefault()
              e.stopPropagation()
            }
          }
        }}
        className={
          'card score-card score-workspace' +
          (expanded ? ' expanded' : '') +
          (wideExpanded ? ' wide-expanded' : '')
        }
        data-notation={style}
        style={expanded ? ({ '--score-zoom': zoom } as CSSProperties) : undefined}
      >
        <div className="card-heading">
          {expanded && <strong className="focus-title">{lesson.title}</strong>}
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
          {inlineRange && rangeStatus}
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
              <span>{expanded ? '退出专注' : '专注'}</span>
            </button>
            <button className="help" aria-label="怎么看谱" onClick={help}>
              <CircleHelp />
              <span>怎么看谱</span>
            </button>
          </div>
        </div>
        {!inlineRange && rangeStatus}
        {tab}
        {board}
        {/* 底栏脱离谱面的滚动与缩放容器，翻页或切换指板不会移动播放键。 */}
        {createPortal(
          <div
            className={'transport play-dock' + (expanded ? ' in-focus' : '')}
            ref={ref}
            role="group"
            aria-label="跟练控制"
          >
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
                  {player.effectiveTempo} <span>BPM</span>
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
              <button className="skip" title="上一个音（←）" aria-label="上一个音" onClick={() => stepBy(-1)}>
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
              <button className="skip" title="下一个音（→）" aria-label="下一个音" onClick={() => stepBy(1)}>
                <SkipForward />
              </button>
            </div>
            <div className="sound-controls">
              <button
                className="tool"
                aria-label="循环播放"
                title={loop ? '循环 ' + rangeLabel : '循环播放'}
                aria-pressed={!!loop || prefs.loop}
                aria-expanded={popup === 'loop'}
                onClick={() => setPopup(popup === 'loop' ? null : 'loop')}
              >
                <Repeat />
                <span className="loop-label">{rangeLabel || '循环'}</span>
              </button>
              {popup === 'loop' && (
                <LoopPanel
                  legacy={prefs.loop}
                  player={player}
                  first={firstBar}
                  last={Math.min(lastBar, measures.length)}
                  tempo={tempo}
                  apply={(v) => {
                    chooseLoop(v)
                    if (prefs.loop) setPrefs({ ...prefs, loop: false })
                    setPopup(null)
                  }}
                />
              )}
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
                className="tool backing-trigger"
                aria-label="节奏伴奏"
                title={mix.enabled ? '伴奏 · ' + mix.style : '节奏伴奏已关闭'}
                aria-expanded={popup === 'backing'}
                data-active={mix.enabled && mix.backingVolume > 0}
                onClick={() => setPopup(popup === 'backing' ? null : 'backing')}
              >
                <Drum />
                <span>伴奏</span>
              </button>
              {popup === 'backing' && (
                <div className="bubble mix-popover">
                  <Accompaniment close={() => setPopup(null)} />
                </div>
              )}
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
                <div className="bubble mix-popover">
                  <Mixer close={() => setPopup(null)} />
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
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
