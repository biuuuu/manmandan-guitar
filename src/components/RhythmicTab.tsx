import { useCallback, useState, type CSSProperties } from 'react'
import { Tabs } from './Board'
import { AppTooltip, type TooltipTarget } from './ui/AppTooltip'
import { ChordPreviewCard, TabChord, type ChordPreviewState } from './tab/ChordPreview'
import { ArpWave, RestMark, Stem, StrumArrow, Tie } from './tab/TabSymbols'
import { loc, pitch, strings, type Lesson, type Step } from '../lib/music'
import { canUseCrosses, chordViews, notate, plainViews, tabStyleFor, values } from '../lib/notation'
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
    const meter = lesson.barMeters?.[b] ?? beats
    const previousMeter = lesson.barMeters?.[b - 1] ?? ranges[b - 1]?.beats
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
        {complete && (b === 0 || (original && meter !== previousMeter)) && (
          <div
            className="tab-meter"
            role="img"
            aria-label={meter === 2 ? '二四拍' : meter === 3 ? '三四拍' : '四四拍'}
          >
            <span>{meter}</span>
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
                      <span className="tab-number" data-fret={p.unknownFret ? undefined : p.fret}>
                        {p.harmonic ? `<${p.fret}>` : crosses || p.unknownFret ? '×' : p.fret}
                      </span>
                      {(duration === 1.5 || duration === 3 || duration === 6) && (
                        <span aria-hidden className="tab-dot" />
                      )}
                      {toTie && <Tie />}
                    </span>
                  ))
                )}
                {syllables && !notes[0]?.unknownFret && (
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
                    {meter - beats + (index - start) / division + 1}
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
                    const nextAt = k + 1 < barItems.length ? barItems[k + 1].at : totalSpan
                    const playing = !peek && cursor >= start + item.at && cursor < start + nextAt
                    return (
                      <span
                        key={`${item.at}-${k}`}
                        className={'tab-lyric vocal-lyric' + (playing ? ' counting' : '')}
                        style={{ left: `calc(var(--anchor, 14px) + ${(item.at * 100) / totalSpan}%)` }}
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
