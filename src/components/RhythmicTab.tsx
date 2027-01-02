import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Tabs } from './Board'
import { AppTooltip, type TooltipTarget } from './ui/AppTooltip'
import { ChordPreviewCard, TabChord, type ChordPreviewState } from './tab/ChordPreview'
import { ArpWave, RestMark, Stem, StrumArrow, Tie } from './tab/TabSymbols'
import { legatoLinks } from '../lib/articulation'
import { loc, pitch, strings, type Lesson, type Step } from '../lib/music'
import {
  canUseCrosses,
  chordViews,
  crossMask,
  fitMeasure,
  notate,
  plainViews,
  tabDensities,
  tabDensityLabels,
  tabStyleFor,
  values,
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
  desktopFull = false,
  scoreWidth = 0,
  firstBar = 1,
}: ScoreOptions &
  Pick<Player, 'cursor' | 'peek' | 'seek'> & {
    syllables?: boolean
    showLyrics?: boolean
    onShowLyrics?: (visible: boolean) => void
    wideExpanded?: boolean
    desktopFull?: boolean
    scoreWidth?: number
    firstBar?: number
  }) {
  const { steps, division } = lesson
  const beatsPerBar = lesson.beatsPerBar ?? 4
  const perBar = division * beatsPerBar
  const bars = useMemo(() => {
    const ranges = measureRanges(lesson)
    return notate(lesson).map((notes, index) => ({ ...ranges[index], notes }))
  }, [lesson])
  const seekRef = useRef(seek)
  useLayoutEffect(() => {
    seekRef.current = seek
  }, [seek])
  const original = !!lesson.barBeats
  const simple = original && prefs.tabStyle === '入门'
  const crosses = tabStyleFor(lesson, prefs.tabStyle) === '和弦 × 谱'
  const crossMarks = useMemo(() => (crosses ? crossMask(lesson) : []), [crosses, lesson])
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
  const symbols = useMemo(() => bars.flatMap(({ notes }) => notes), [bars])
  const active = !peek && symbols.find((n) => n.index <= cursor && cursor < n.index + n.span)
  const label = active && values[active.duration]
  const tiedBeats =
    active &&
    active.toTie &&
    symbols.filter((n) => n.attack === active.attack).reduce((sum, n) => sum + n.span, 0) / division
  // 放大后按实际可用的谱宽重新分行，确保手机上每个小节完整显示。
  // 大屏看全谱时每行最多四小节。遇到密集节奏整首统一回退，避免谱行宽窄交替。
  const spacious = desktopFull && scoreWidth >= 1440 && bars.every(({ notes }) => notes.length <= 10)
  const perRow = spacious ? 4 : scoreWidth >= 720 && (lesson.twoBarsPerRow || wideExpanded) ? 2 : 1
  const staffWidth = Math.max(120, ((scoreWidth || 360) - (scoreWidth < 660 ? 42 : 58)) / perRow)
  const renderBar = useCallback(
    (b: number, cursor: number) => {
      const { notes: bar, start, end, beats } = bars[b]
      const totalSpan = end - start
      const meter = lesson.barMeters?.[b] ?? beats
      const previousMeter = lesson.barMeters?.[b - 1] ?? bars[b - 1]?.beats
      const spacing = original ? fitMeasure(bar, staffWidth) : undefined
      const changes = bar.map(({ attack, fromTie }, i) => {
        const source = steps[attack]
        const name = source.chordLabel ?? source.chord
        const previous = i > 0 ? steps[bar[i - 1].attack] : undefined
        return (
          !!name &&
          !fromTie &&
          (name !== (previous?.chordLabel ?? previous?.chord) || source.chordShape !== previous?.chordShape)
        )
      })
      // 连续换和弦遇上窄屏大字号时，让相邻手形各退半个间距。只移图，不移动音符和起拍线。
      const shifts = bar.map(() => 0)
      if (spacing && staffWidth < 450) {
        let previous = -1,
          distance = 0
        const gap = staffWidth < 223 ? 34 : 46
        changes.forEach((changed, i) => {
          if (changed) {
            if (previous >= 0 && distance < gap) {
              const shift = (gap - distance) / 2
              shifts[previous] -= shift
              shifts[i] += shift
            }
            previous = i
            distance = 0
          }
          distance += spacing.widths[i]
        })
      }
      return (
        <div className="bar" key={b} data-measure={firstBar + b} style={{ flex: original ? 1 : totalSpan }}>
          {original && (
            <span className="measure-number" aria-hidden>
              {firstBar + b}
            </span>
          )}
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
              spacing
                ? ({
                    '--anchor': spacing.anchor + 'px',
                    '--digit': 'min(' + spacing.digit + 'px, var(--score-digit))',
                  } as CSSProperties)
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
              const playing = index <= cursor && cursor < index + span
              const value = values[duration]
              const chordName = source.chordLabel ?? chord
              const showChord = chordName && changes[j]
              const next = bar[j + 1] && steps[bar[j + 1].attack]
              const linkNotes = original && !fromTie && next ? legatoLinks(source, next) : []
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
                (!fromTie && !isRest && source.staccato ? '，断音' : '') +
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
                (!fromTie && !isRest && source.staccato ? ' · 断音' : '') +
                (lyricsOn && source.lyric ? ' · 「' + source.lyric + '」' : '') +
                (step.fermata ? ' · 延长音' : '')
              // 原谱只压缩留白，不改时值，统一锚定在起音点以对齐符杠与拍感。
              const layout = {
                flex: spacing?.widths[j] ?? span,
                '--span': original ? 1 : span,
                '--diagram-shift': shifts[j] ? shifts[j] + 'px' : undefined,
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
                  onClick={() => seekRef.current(attack)}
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
                  {!fromTie && !isRest && source.staccato && <span aria-hidden className="tab-staccato" />}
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
                  {linkNotes.map((link) => (
                    <svg
                      key={link.string}
                      aria-hidden
                      className={'tab-connection' + (link.kind === 'slide' ? ' is-slide' : '')}
                      viewBox="0 0 100 10"
                      preserveAspectRatio="none"
                      style={{ '--string': link.string } as CSSProperties}
                    >
                      <path
                        d={
                          link.kind === 'slide'
                            ? link.toFret < link.fromFret
                              ? 'M0 1 L100 9'
                              : 'M0 9 L100 1'
                            : 'M0 9 Q50 -6 100 9'
                        }
                      />
                    </svg>
                  ))}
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
                        (technique === 'arp' ? (
                          <ArpWave />
                        ) : (
                          <StrumArrow up={steps[attack].stroke === 'up'} />
                        ))}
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
                        <span
                          className="tab-number"
                          data-harmonic={p.harmonic || undefined}
                          data-fret={p.unknownFret ? undefined : p.fret}
                        >
                          {p.harmonic ? `<${p.fret}>` : crossMarks[attack] || p.unknownFret ? '×' : p.fret}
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
                    <span
                      className={'tab-lyric' + (playing ? ' counting' : '')}
                      aria-hidden
                      style={
                        spacing && source.lyric.length > 1
                          ? { fontSize: Math.min(13, (spacing.widths[j] - 1) / source.lyric.length) }
                          : undefined
                      }
                    >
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
                const centers = spacing?.lyricCenters(barItems)
                return (
                  <div className="vocal-row" aria-hidden>
                    {barItems.map((item, k) => {
                      const nextAt = k + 1 < barItems.length ? barItems[k + 1].at : totalSpan
                      const playing = cursor >= start + item.at && cursor < start + nextAt
                      return (
                        <span
                          key={`${item.at}-${k}`}
                          className={'tab-lyric vocal-lyric' + (playing ? ' counting' : '')}
                          style={{ left: 100 * (centers?.[k] ?? item.at / totalSpan) + '%' }}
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
    },
    [
      bars,
      lesson,
      original,
      staffWidth,
      firstBar,
      complete,
      steps,
      lyricsOn,
      crossMarks,
      dismissTip,
      chordPreview,
      hoverChord,
      leaveChord,
      pinChord,
      simple,
      syllables,
      counts,
      division,
    ],
  )
  // 长谱只更新游标所在的小节，避免每个计时格都重建全曲的音符和和弦图。
  const idleBars = useMemo(
    () => (bars.length > 6 ? bars.map((_, i) => renderBar(i, -1)) : []),
    [bars, renderBar],
  )
  const renderMeasure = (bar: (typeof bars)[number], i: number) =>
    !peek && cursor >= bar.start && cursor < bar.end
      ? renderBar(i, cursor)
      : (idleBars[i] ?? renderBar(i, -1))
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
          ? Array.from({ length: Math.ceil(bars.length / perRow) }, (_, ri) => (
              <div
                className="original-row"
                key={ri}
                style={{ gridTemplateColumns: `repeat(${perRow},minmax(0,1fr))` }}
              >
                {bars
                  .slice(ri * perRow, (ri + 1) * perRow)
                  .map((bar, i) => renderMeasure(bar, ri * perRow + i))}
              </div>
            ))
          : bars.map(renderMeasure)}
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
            <div className="score-zoom" role="group" aria-label="谱面大小">
              {tabDensities.map((value) => (
                <button
                  key={value}
                  aria-pressed={prefs.tabDensity === value}
                  onClick={() => setPrefs({ ...prefs, tabDensity: value })}
                >
                  {tabDensityLabels[value]}
                </button>
              ))}
            </div>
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
