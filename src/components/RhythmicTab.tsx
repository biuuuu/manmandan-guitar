import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { Tabs } from './Board'
import { AppTooltip, type TooltipTarget } from './ui/AppTooltip'
import { loc, pitch, strings, type Lesson, type Step } from '../lib/music'
import {
  canUseCrosses,
  chordViews,
  notate,
  plainViews,
  tabStyleFor,
  values,
  type Beam,
  type Duration,
  type NotatedNote,
} from '../lib/notation'
import { measureRanges } from '../lib/tablature'
import type { Player, Prefs } from '../hooks/player'

type ScoreOptions = { lesson: Lesson; prefs: Prefs; setPrefs: (next: Prefs) => void }

export function ScoreModes({ lesson, prefs, setPrefs }: ScoreOptions) {
  return (
    <div className="score-modes">
      <Tabs
        label="六线谱模式"
        items={canUseCrosses(lesson) ? chordViews : plainViews}
        value={tabStyleFor(lesson, prefs.tabStyle)}
        set={(tabStyle) => setPrefs({ ...prefs, tabStyle })}
      />
    </div>
  )
}

// 符干从最高的音向下穿过谱线。第二、第三道符杠分别区分十六分和三十二分音符。
function Stem({
  duration,
  beam,
  beam16,
  beam32,
}: {
  duration: Duration
  beam?: Beam
  beam16?: NotatedNote['beam16']
  beam32?: NotatedNote['beam16']
}) {
  if (duration === 8) return null
  return (
    <>
      <span aria-hidden className={'rhythm-stem' + (duration === 4 || duration === 6 ? ' half' : '')} />
      {(beam === 'start' || beam === 'middle') && <span aria-hidden className="tab-beam" />}
      {beam16 === 'start' && <span aria-hidden className="tab-beam secondary" />}
      {beam16 === 'left' && <span aria-hidden className="tab-beam secondary stub-left" />}
      {beam16 === 'right' && <span aria-hidden className="tab-beam secondary stub-right" />}
      {beam32 === 'start' && <span aria-hidden className="tab-beam tertiary" />}
      {beam32 === 'left' && <span aria-hidden className="tab-beam tertiary stub-left" />}
      {beam32 === 'right' && <span aria-hidden className="tab-beam tertiary stub-right" />}
      {beam === 'flag' && (
        <svg aria-hidden className="tab-flag" viewBox="0 0 13 21">
          <path d="M0 21 C2 15 13 13 9 0 C17 13 5 18 1 21Z" />
          {beam16 === 'flag' && <path d="M0 15 C2 9 13 7 9 -4 C17 7 5 12 1 15Z" />}
          {beam32 === 'flag' && <path d="M0 9 C2 3 13 1 9 -10 C17 1 5 6 1 9Z" />}
        </svg>
      )}
    </>
  )
}

function ArpWave() {
  return (
    <span aria-hidden className="tab-arp">
      <svg viewBox="0 0 10 40" preserveAspectRatio="none">
        <path
          d="M5 39 Q1 35 5 31 Q9 27 5 23 Q1 19 5 15 Q9 11 5 7 Q3 5 5 2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

function StrumArrow({ up = false }: { up?: boolean }) {
  return <span aria-hidden className={'tab-strum' + (up ? ' up' : '')} />
}

function RestMark({ duration }: { duration: Duration }) {
  if (duration <= 1.5) {
    const hooks = duration === 0.25 ? [6, 13, 20] : duration === 0.5 ? [9, 17] : [13]
    return (
      <svg aria-hidden className="tab-rest-svg" viewBox="0 0 14 28">
        <path d="M12 6 5 26" stroke="currentColor" strokeWidth="1.8" />
        {hooks.map((y) => (
          <path
            key={y}
            d={`M3 ${y - 2} C0 ${y - 2} 1 ${y + 6} 11 ${y - 1}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        ))}
      </svg>
    )
  }
  return duration >= 4 ? (
    <svg aria-hidden className="tab-rest-svg half" viewBox="0 0 18 10">
      <rect x="2" y="2" width="14" height="5" rx="1" fill="currentColor" />
    </svg>
  ) : (
    <svg aria-hidden className="tab-rest-svg" viewBox="0 0 14 28">
      <path
        d="M5 3 L10 9 L5 14 L10 20 C8 19 6 19 5 21 C4 23 6 25 8 26"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Tie() {
  return (
    <svg aria-hidden className="tab-tie" viewBox="0 0 100 12" preserveAspectRatio="none">
      <path d="M0 0 Q50 19 100 0 Q50 12 0 0Z" />
    </svg>
  )
}

type ChordPreviewState = {
  el: HTMLElement
  name: string
  shape: string
  barre?: Step['chordBarre']
  pinned: boolean
}

function ChordDiagramSvg({
  shape,
  barre,
  detailed = false,
}: {
  shape: string
  barre?: Step['chordBarre']
  detailed?: boolean
}) {
  const frets = [...shape].map((p) => (p === 'x' ? -1 : Number(p)))
  const positive = frets.filter((fret) => fret > 0)
  const lowest = positive.length ? Math.min(...positive) : 1
  const first = positive.length && Math.max(...frets) > 5 ? lowest : 1
  const width = 31
  const top = 11
  const row = 7
  return (
    <svg viewBox={detailed ? '0 0 47 56' : '0 0 47 49'} aria-hidden="true">
      {first > 1 && (
        <text x={detailed ? '1.5' : '1'} y={top + 5}>
          {first}
        </text>
      )}
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          d={`M10 ${top + i * row}h${width}`}
          className={i === 0 && first === 1 ? 'nut' : undefined}
        />
      ))}
      {frets.map((fret, i) => {
        const x = 10 + (i * width) / 5
        return (
          <g key={i}>
            <path d={`M${x} ${top}v${5 * row}`} />
            {fret === -1 && (
              <text x={x} y="8" textAnchor="middle">
                ×
              </text>
            )}
            {fret === 0 && <circle cx={x} cy="5.5" r="2" fill="none" />}
            {fret > 0 && (
              <circle
                cx={x}
                cy={top + (fret - first + 0.5) * row}
                r={detailed ? '2.65' : '2.4'}
                className={detailed ? 'finger-dot' : undefined}
              />
            )}
            {detailed && (
              <text x={x} y="53" textAnchor="middle" className="string-num">
                {6 - i}
              </text>
            )}
          </g>
        )
      })}
      {barre && (
        <path
          data-fret={barre.fret}
          className="barre"
          d={`M${10 + ((6 - barre.from) * width) / 5} ${top + (barre.fret - first + 0.5) * row}H${10 + ((6 - barre.to) * width) / 5}`}
        />
      )}
    </svg>
  )
}

function chordFingeringInfo(
  shape: string,
  barre?: Step['chordBarre'],
): { barreText: string | null; notes: string[] } {
  const frets = [...shape].map((p) => (p === 'x' ? -1 : Number(p)))
  const barreText = barre ? `横按 ${barre.fret} 品（${barre.from}–${barre.to} 弦）` : null
  const notes: string[] = []
  frets.forEach((fret, i) => {
    const str = 6 - i
    if (fret > 0 && !(barre && fret === barre.fret && str <= barre.from && str >= barre.to)) {
      notes.push(`${str}弦${fret}品`)
    }
  })
  return { barreText, notes }
}

function ChordPreviewCard({ preview, onClose }: { preview: ChordPreviewState | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!preview || !ref.current || !preview.el.isConnected) {
      setPos(null)
      return
    }
    const anchor = preview.el.getBoundingClientRect()
    const card = ref.current.getBoundingClientRect()
    const gap = 10
    const below = anchor.top - card.height - gap < 8
    const idealTop = below ? anchor.bottom + gap : anchor.top - card.height - gap
    const maxTop = Math.max(8, window.innerHeight - card.height - 8)
    const top = Math.min(Math.max(8, idealTop), maxTop)
    const idealLeft = anchor.left + anchor.width / 2 - card.width / 2
    const maxLeft = Math.max(8, window.innerWidth - card.width - 8)
    const left = Math.min(Math.max(8, idealLeft), maxLeft)
    setPos({ left, top })
  }, [preview])

  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onScroll = () => onClose()
    const onDown = (e: PointerEvent) => {
      if (!preview.pinned) return
      const target = e.target as Node
      if (ref.current?.contains(target) || preview.el.contains(target)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [preview, onClose])

  if (!preview) return null
  return createPortal(
    <div
      ref={ref}
      data-chord-preview={preview.pinned ? 'pinned' : 'hover'}
      className={'chord-preview-card' + (preview.pinned ? ' pinned' : '')}
      style={pos ? { left: pos.left, top: pos.top, opacity: 1 } : { left: -9999, top: -9999, opacity: 0 }}
    >
      <div className="chord-preview-head">
        <b>{preview.name}</b>
        {preview.pinned ? (
          <button type="button" aria-label="关闭和弦放大图" onClick={onClose}>
            <X size={14} />
          </button>
        ) : (
          <span>点击固定</span>
        )}
      </div>
      <div className="chord-preview-diagram">
        <ChordDiagramSvg shape={preview.shape} barre={preview.barre} detailed />
      </div>
      {(() => {
        const { barreText, notes } = chordFingeringInfo(preview.shape, preview.barre)
        return (
          <small className="chord-fingering">
            {barreText && <span className="chord-fingering-barre">{barreText}</span>}
            {notes.length > 0 ? (
              <span className="chord-fingering-notes">
                {notes.map((item) => (
                  <span key={item} className="chord-fingering-item">
                    {item}
                  </span>
                ))}
              </span>
            ) : (
              !barreText && <span>空弦即可弹响</span>
            )}
          </small>
        )
      })()}
    </div>,
    document.body,
  )
}

function TabChord({
  name,
  shape,
  barre,
  active = false,
  onHover,
  onLeave,
  onPin,
}: {
  name: string
  shape?: string
  barre?: Step['chordBarre']
  active?: boolean
  onHover?: (el: HTMLElement, name: string, shape: string, barre?: Step['chordBarre']) => void
  onLeave?: () => void
  onPin?: (el: HTMLElement, name: string, shape: string, barre?: Step['chordBarre']) => void
}) {
  if (!shape) return <b className="chord-name">{name}</b>
  return (
    <span
      className={'chord-name tab-chord' + (active ? ' active' : '')}
      data-shape={shape}
      onPointerEnter={(e) => {
        if (e.pointerType === 'touch') return
        e.stopPropagation()
        onHover?.(e.currentTarget, name, shape, barre)
      }}
      onPointerLeave={(e) => {
        e.stopPropagation()
        onLeave?.()
      }}
      onClick={(e) => {
        e.stopPropagation()
        onPin?.(e.currentTarget, name, shape, barre)
      }}
    >
      <b>{name}</b>
      <ChordDiagramSvg shape={shape} barre={barre} />
    </span>
  )
}

export function RhythmicTab({
  lesson,
  cursor,
  peek,
  seek,
  prefs,
  setPrefs,
  syllables = false,
  showLyrics,
  onShowLyrics,
  wideExpanded = false,
}: ScoreOptions &
  Pick<Player, 'cursor' | 'peek' | 'seek'> & {
    syllables?: boolean
    showLyrics?: boolean
    onShowLyrics?: (visible: boolean) => void
    wideExpanded?: boolean
  }) {
  const { steps, division } = lesson
  const beatsPerBar = lesson.beatsPerBar ?? 4
  const perBar = division * beatsPerBar
  const ranges = measureRanges(lesson)
  const bars = notate(lesson).map((notes, index) => ({ ...ranges[index], notes }))
  const original = !!lesson.barBeats
  const simple = original && prefs.tabStyle === '入门'
  const crosses = tabStyleFor(lesson, prefs.tabStyle) === '和弦 × 谱'
  const counts = prefs.tabCounts && !syllables
  const hasLyrics = steps.some((s) => !!s.lyric) || !!lesson.vocalLyrics?.length
  const [localLyrics, setLocalLyrics] = useState(true)
  const [tip, setTip] = useState<TooltipTarget | null>(null)
  const [chordPreview, setChordPreview] = useState<ChordPreviewState | null>(null)
  const dismissTip = useCallback(() => setTip(null), [])
  const closeChordPreview = useCallback(() => setChordPreview(null), [])
  const hoverChord = useCallback(
    (el: HTMLElement, name: string, shape: string, barre?: Step['chordBarre']) => {
      setTip(null)
      setChordPreview((prev) => (prev?.pinned ? prev : { el, name, shape, barre, pinned: false }))
    },
    [],
  )
  const leaveChord = useCallback(() => {
    setChordPreview((prev) => (prev?.pinned ? prev : null))
  }, [])
  const pinChord = useCallback((el: HTMLElement, name: string, shape: string, barre?: Step['chordBarre']) => {
    setTip(null)
    setChordPreview((prev) =>
      prev?.pinned && prev.el === el ? null : { el, name, shape, barre, pinned: true },
    )
  }, [])
  const lyricsOn = (hasLyrics || original) && (showLyrics ?? localLyrics)
  const complete = original || steps.length % perBar === 0
  const symbols = bars.flatMap(({ notes }) => notes)
  const active = !peek && symbols.find((n) => n.index <= cursor && cursor < n.index + n.span)
  const label = active && values[active.duration]
  const tiedBeats =
    active &&
    active.toTie &&
    symbols.filter((n) => n.attack === active.attack).reduce((sum, n) => sum + n.span, 0) / division
  const renderBar = ({ notes: bar, start, end, beats }: (typeof bars)[number], b: number) => {
    const totalSpan = end - start
    const minSpan = original ? Math.min(...bar.map((n) => n.span)) : 1
    // 保证极短音（三十二分/十六分）至少拥有 22–24px，长音按真实时值自然留白。
    const minStaffW =
      minSpan <= 3
        ? Math.ceil((totalSpan / 3) * 24)
        : minSpan <= 6
          ? Math.ceil((totalSpan / 6) * 22)
          : Math.ceil((totalSpan / 12) * 32)
    return (
      <div className="bar" key={b} style={{ flex: original ? 1 : totalSpan }}>
        <div aria-hidden className="tab-label">
          <span>T</span>
          <span>A</span>
          <span>B</span>
        </div>
        {complete && (b === 0 || (original && beats !== ranges[b - 1].beats)) && (
          <div className="tab-meter" role="img" aria-label={beats === 2 ? '二四拍' : '四四拍'}>
            <span>{beats}</span>
            <span>4</span>
          </div>
        )}
        <div
          className="staff"
          style={
            original
              ? ({ '--event-count': bar.length, '--min-staff-w': `${minStaffW}px` } as CSSProperties)
              : undefined
          }
        >
          <div aria-hidden className="lines">
            {strings.map((s) => (
              <i key={s} />
            ))}
          </div>
          {bar.map((note, j) => {
            const { index, span, duration, attack, fromTie, toTie, beam, beam16, beam32, tuplet } = note
            const step = steps[index]
            const source = steps[attack]
            const { notes, chord, technique } = source
            const playing = note === active
            const value = values[duration]
            const chordName = source.chordLabel ?? chord
            const previous = j > 0 ? steps[bar[j - 1].attack] : undefined
            const showChord =
              chordName &&
              !fromTie &&
              (chordName !== (previous?.chordLabel ?? previous?.chord) ||
                source.chordShape !== previous?.chordShape)
            const next = bar[j + 1] && steps[bar[j + 1].attack]
            const linkNote =
              original &&
              !fromTie &&
              (technique === 'slide' || technique === 'hammer' || technique === 'pull') &&
              next
                ? notes.find((p) => next.notes.some((q) => q.string === p.string && q.fret !== p.fret))
                : undefined
            const techHint =
              !fromTie && technique === 'arp'
                ? '，琶音'
                : !fromTie && technique === 'strum'
                  ? '，AM 技巧 / 扫弦'
                  : !fromTie && technique === 'slide'
                    ? '，滑音'
                    : !fromTie && technique === 'hammer'
                      ? '，击弦'
                      : !fromTie && technique === 'pull'
                        ? '，勾弦'
                        : !fromTie && technique === 'roll'
                          ? '，轮扫'
                          : ''
            const isRest = !!source.rest
            const isStrum = !isRest && !!source.stroke && technique !== 'strum'
            const strokeText =
              isStrum && source.stroke === 'up'
                ? '，上扫'
                : isStrum && technique === 'arp'
                  ? '，琶音扫弦'
                  : isStrum
                    ? '，下扫'
                    : ''
            const hint =
              (isRest
                ? '休止，'
                : (fromTie ? '延音，不再拨弦。点此试听起音。' : '') +
                  (chordName ? chordName + ' 和弦，' : '') +
                  (isStrum && !original
                    ? strokeText.slice(1)
                    : notes.map(loc).join(' 同时拨 ') + techHint + (fromTie ? '' : strokeText)) +
                  '，') +
              value.name +
              '，' +
              value.beats +
              (lyricsOn && source.lyric ? '，歌词：' + source.lyric : '') +
              (step.fermata ? '，延长音' : '')
            const tipTitle = isRest
              ? '休止'
              : (fromTie ? '延音 · ' : '') +
                (chordName ? chordName + ' · ' : '') +
                (isStrum && !original
                  ? strokeText.slice(1)
                  : notes.map(loc).join(' + ') + techHint + (fromTie ? '' : strokeText))
            const tipMeta =
              value.name +
              ' · ' +
              value.beats +
              (lyricsOn && source.lyric ? ' · 「' + source.lyric + '」' : '') +
              (step.fermata ? ' · 延长音' : '')
            // 原谱按真实时值线性比例留白（长音占宽、短音紧凑），统一锚定在起音点以对齐符杠与拍感。
            const layout = {
              flex: span,
              '--span': original ? 1 : span,
              '--center': original ? 'var(--anchor, 14px)' : 50 / span + '%',
              '--stem-string': Math.min(...notes.map((p) => p.string)),
              '--max-string': Math.max(...notes.map((p) => p.string)),
            } as CSSProperties
            return (
              <button
                key={index}
                data-beat={index + 1}
                data-duration={duration}
                data-span={span}
                data-tuplet={tuplet}
                className={'beat' + (playing ? ' selected' : '')}
                style={layout}
                aria-pressed={playing}
                aria-label={hint}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch')
                    setTip({ el: e.currentTarget, title: tipTitle, meta: tipMeta })
                }}
                onPointerLeave={dismissTip}
                onFocus={(e) => setTip({ el: e.currentTarget, title: tipTitle, meta: tipMeta })}
                onBlur={dismissTip}
                onClick={() => seek(attack)}
              >
                {showChord && (
                  <TabChord
                    name={chordName}
                    shape={source.chordShape}
                    barre={source.chordBarre}
                    active={chordPreview?.name === chordName && chordPreview?.shape === source.chordShape}
                    onHover={hoverChord}
                    onLeave={leaveChord}
                    onPin={pinChord}
                  />
                )}
                {step.section && <b className="tab-section">{step.section}</b>}
                {step.fermata && (
                  <span aria-hidden className="tab-fermata">
                    𝄐
                  </span>
                )}
                {!fromTie && ((!isStrum && technique === 'arp') || technique === 'roll') && <ArpWave />}
                {!fromTie && technique === 'strum' && (
                  <>
                    <span aria-hidden className="tab-tech strum-star">
                      *
                    </span>
                    <StrumArrow />
                  </>
                )}
                {!fromTie && technique === 'slide' && (
                  <span aria-hidden className="tab-tech slide">
                    sl.
                  </span>
                )}
                {!fromTie && technique === 'hammer' && (
                  <span aria-hidden className="tab-tech hammer">
                    H
                  </span>
                )}
                {!fromTie && technique === 'pull' && (
                  <span aria-hidden className="tab-tech">
                    P
                  </span>
                )}
                {!fromTie && technique === 'roll' && (
                  <span aria-hidden className="tab-tech">
                    轮扫
                  </span>
                )}
                {linkNote && (
                  <svg
                    aria-hidden
                    className={'tab-connection' + (technique === 'slide' ? ' is-slide' : '')}
                    viewBox="0 0 100 10"
                    preserveAspectRatio="none"
                    style={{ '--string': linkNote.string } as CSSProperties}
                  >
                    <path d={technique === 'slide' ? 'M0 9 L100 1' : 'M0 9 Q50 -6 100 9'} />
                  </svg>
                )}
                <span className="beat-band" />
                {!isRest && !simple && (
                  <Stem duration={duration} beam={beam} beam16={beam16} beam32={beam32} />
                )}
                {!simple && tuplet && (
                  <span aria-hidden className={'tab-tuplet ' + tuplet}>
                    {tuplet === 'middle' && <b>3</b>}
                  </span>
                )}
                {!fromTie && original && isStrum && technique !== 'roll' && (
                  <>
                    <span
                      aria-hidden
                      className={'tab-tech strum-dir' + (source.stroke === 'up' ? ' up' : '')}
                    >
                      {source.stroke === 'up' ? '上' : '下'}
                    </span>
                    <StrumArrow up={source.stroke === 'up'} />
                  </>
                )}
                {isRest ? (
                  <span className="tab-rest" aria-hidden>
                    <RestMark duration={duration} />
                    {(duration === 1.5 || duration === 3 || duration === 6) && <i className="rest-dot" />}
                  </span>
                ) : isStrum && !original ? (
                  <span
                    className={'tab-strum-span' + (steps[attack].stroke === 'up' ? ' up' : '')}
                    aria-hidden
                    style={{ '--string': 3 } as CSSProperties}
                  >
                    {!fromTie &&
                      (technique === 'arp' ? <ArpWave /> : <StrumArrow up={steps[attack].stroke === 'up'} />)}
                    {(duration === 1.5 || duration === 3 || duration === 6) && (
                      <span aria-hidden className="tab-dot" />
                    )}
                    {toTie && <Tie />}
                  </span>
                ) : (
                  notes.map((p) => (
                    <span
                      key={p.string}
                      className="tab-mark"
                      data-string={p.string}
                      style={{ '--string': p.string } as CSSProperties}
                    >
                      <span className="tab-number" data-fret={p.fret}>
                        {crosses ? '×' : p.fret}
                      </span>
                      {(duration === 1.5 || duration === 3 || duration === 6) && (
                        <span aria-hidden className="tab-dot" />
                      )}
                      {toTie && <Tie />}
                    </span>
                  ))
                )}
                {syllables && (
                  <span className={'beat-label' + (playing ? ' counting' : '')}>
                    {pitch(notes[0]).syllable}
                  </span>
                )}
                {lyricsOn && !fromTie && source.lyric && (
                  <span className={'tab-lyric' + (playing ? ' counting' : '')} aria-hidden>
                    {source.lyric}
                  </span>
                )}
                {counts && original && (index - start) % division === 0 && (
                  <span className={'beat-label' + (playing ? ' counting' : '')}>
                    {(index - start) / division + 1}
                  </span>
                )}
                {counts &&
                  !original &&
                  Array.from({ length: span }, (_, k) => {
                    const offset = index + k - start
                    const sub =
                      division === 4
                        ? ['' + (Math.floor(offset / 4) + 1), 'e', '&', 'a'][offset % 4]
                        : offset % division
                          ? '&'
                          : offset / division + 1
                    return (
                      <span
                        key={k}
                        className={
                          'beat-label' +
                          (playing && cursor === index + k ? ' counting' : '') +
                          (division === 4 && offset % 2 ? ' sub' : '')
                        }
                        style={{ left: ((k + 0.5) * 100) / span + '%' }}
                      >
                        {sub}
                      </span>
                    )
                  })}
              </button>
            )
          })}
          {lyricsOn &&
            lesson.vocalLyrics &&
            (() => {
              const barItems = lesson.vocalLyrics.filter((v) => v.bar === b)
              if (!barItems.length) return null
              return (
                <div className="vocal-row" aria-hidden>
                  {barItems.map((item, k) => {
                    const nextAt = k + 1 < barItems.length ? barItems[k + 1].at : perBar
                    const playing = !peek && cursor >= start + item.at && cursor < start + nextAt
                    return (
                      <span
                        key={`${item.at}-${k}`}
                        className={'tab-lyric vocal-lyric' + (playing ? ' counting' : '')}
                        style={{ left: ((item.at + 0.5) * 100) / perBar + '%' }}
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
    )
  }
  // 原谱按整首统一排版：twoBarsPerRow 或宽屏放大模式下固定两小节同行，否则整首一行一小节。
  const twoPerRow = !!lesson.twoBarsPerRow || wideExpanded
  const barRows: { bar: (typeof bars)[number]; index: number }[][] = []
  if (original) {
    const step = twoPerRow ? 2 : 1
    for (let i = 0; i < bars.length; i += step) {
      const pair = [{ bar: bars[i], index: i }]
      if (step === 2 && bars[i + 1]) pair.push({ bar: bars[i + 1], index: i + 1 })
      barRows.push(pair)
    }
  }
  return (
    <>
      <div
        className={
          'score-grid rhythmic' +
          (original ? ' original-tab' : '') +
          (simple ? ' tab-without-stems' : '') +
          (complete ? '' : ' incomplete') +
          (steps.length > 8 ? ' long' : '') +
          (!original && perBar >= 16 ? ' dense' : '') +
          (steps[0]?.chord || (original && steps.some((s) => !!s.chordShape)) ? ' with-chord' : '') +
          (!original && steps.some((s) => !!s.chordShape) ? ' has-diagrams' : '') +
          (counts || syllables ? ' captioned' : '') +
          (lyricsOn && hasLyrics ? ' with-lyrics' : '')
        }
      >
        {original
          ? barRows.map((row, ri) => (
              <div className={'original-row' + (twoPerRow ? ' two-per-row' : '')} key={ri}>
                {row.map(({ bar, index }) => renderBar(bar, index))}
              </div>
            ))
          : bars.map(renderBar)}
      </div>
      <div className="rhythm-readout">
        {label ? (
          <span>
            <b>{steps[cursor].rest ? '休止' : label.name}</b> · {label.beats}
            {!steps[cursor].rest && steps[cursor].hold
              ? ' · 延音，不再拨弦'
              : tiedBeats && !steps[cursor].rest && ' · 连起来共 ' + tiedBeats + ' 拍'}
          </span>
        ) : (
          <span>点谱试听并查看时值</span>
        )}
        {crosses && <span>按住上方和弦，拨 × 所在的弦</span>}
        {!syllables && (
          <div className="readout-actions">
            {(hasLyrics || original) && (
              <button aria-pressed={lyricsOn} onClick={() => (onShowLyrics ?? setLocalLyrics)(!lyricsOn)}>
                {lyricsOn ? '隐藏歌词' : '显示歌词'}
              </button>
            )}
            <button aria-pressed={counts} onClick={() => setPrefs({ ...prefs, tabCounts: !counts })}>
              {counts ? '隐藏拍数' : '显示拍数'}
            </button>
          </div>
        )}
      </div>
      <AppTooltip target={tip} onDismiss={dismissTip} />
      <ChordPreviewCard preview={chordPreview} onClose={closeChordPreview} />
    </>
  )
}

// 读谱图例沿用谱面本身的符号，避免与通用乐谱字体的二分音符写法混淆。
export function RhythmKey() {
  return (
    <div className="rhythm-key">
      {([2, 1, 0.5, 4, 8, 1.5, 3, 6] as const).map((d) => (
        <div key={d}>
          <span className="key-symbol" aria-hidden>
            <span className="tab-number">0</span>
            <Stem
              duration={d}
              beam={d === 1 || d === 0.5 ? 'start' : undefined}
              beam16={d === 0.5 ? 'start' : undefined}
            />
            {(d === 1 || d === 0.5) && (
              <span className="key-second">
                <span className="tab-number">0</span>
                <Stem
                  duration={d}
                  beam={d === 0.5 ? 'end' : undefined}
                  beam16={d === 0.5 ? 'end' : undefined}
                />
              </span>
            )}
            {(d === 1.5 || d === 3 || d === 6) && <span className="tab-dot" />}
          </span>
          <span>
            {values[d].name}
            <small>
              {d === 1 || d === 0.5 ? '每音' : ''}
              {values[d].beats}
            </small>
          </span>
        </div>
      ))}
    </div>
  )
}
