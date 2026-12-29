import { useState, type CSSProperties } from 'react'
import { Tabs } from './Board'
import { loc, pitch, strings, type Lesson } from '../lib/music'
import {
  canUseCrosses,
  chordViews,
  notate,
  plainViews,
  tabStyleFor,
  values,
  type Beam,
  type Duration,
} from '../lib/notation'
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

// 符干从最高的音向下穿过谱线。同拍内八分与十六分音符共用主符杠，连续十六分音符另画副符杠。
function Stem({
  duration,
  beam,
  beam16,
}: {
  duration: Duration
  beam?: Beam
  beam16?: 'start' | 'end' | 'left' | 'right' | 'flag'
}) {
  if (duration === 8) return null
  return (
    <>
      <span aria-hidden className={'rhythm-stem' + (duration === 4 || duration === 6 ? ' half' : '')} />
      {(beam === 'start' || beam === 'middle') && <span aria-hidden className="tab-beam" />}
      {beam16 === 'start' && <span aria-hidden className="tab-beam secondary" />}
      {beam16 === 'left' && <span aria-hidden className="tab-beam secondary stub-left" />}
      {beam16 === 'right' && <span aria-hidden className="tab-beam secondary stub-right" />}
      {beam === 'flag' && (
        <svg aria-hidden className="tab-flag" viewBox="0 0 13 21">
          <path d="M0 21 C2 15 13 13 9 0 C17 13 5 18 1 21Z" />
          {beam16 === 'flag' && <path d="M0 15 C2 9 13 7 9 -4 C17 7 5 12 1 15Z" />}
        </svg>
      )}
    </>
  )
}

function ArpWave() {
  return (
    <svg aria-hidden className="tab-arp" viewBox="0 0 10 40" preserveAspectRatio="none">
      <path
        d="M5 39 L5 7 M2 9 L5 2 L8 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 37 Q1 34 5 31 Q9 28 5 25 Q1 22 5 19 Q9 16 5 13 Q2 11 5 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  )
}

function StrumArrow({ up = false }: { up?: boolean }) {
  return (
    <svg
      aria-hidden
      className={'tab-strum' + (up ? ' up' : '')}
      viewBox="0 0 12 36"
      preserveAspectRatio="none"
    >
      <path
        d={up ? 'M6 2 L6 30 M2 26 L6 34 L10 26' : 'M6 34 L6 6 M2 10 L6 2 L10 10'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function RestMark({ half = false }: { half?: boolean }) {
  return half ? (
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

export function RhythmicTab({
  lesson,
  cursor,
  peek,
  seek,
  prefs,
  setPrefs,
  syllables = false,
}: ScoreOptions & Pick<Player, 'cursor' | 'peek' | 'seek'> & { syllables?: boolean }) {
  const { steps, division } = lesson
  const beatsPerBar = lesson.beatsPerBar ?? 4
  const perBar = division * beatsPerBar
  const bars = notate(lesson)
  const crosses = tabStyleFor(lesson, prefs.tabStyle) === '和弦 × 谱'
  const counts = prefs.tabCounts && !syllables
  const hasLyrics = steps.some((s) => !!s.lyric) || !!lesson.vocalLyrics?.length
  const [showLyrics, setShowLyrics] = useState(true)
  const lyricsOn = hasLyrics && showLyrics
  const complete = steps.length % perBar === 0
  const symbols = bars.flat()
  const active = !peek && symbols.find((n) => n.index <= cursor && cursor < n.index + n.span)
  const label = active && values[active.duration]
  const tiedBeats =
    active &&
    active.toTie &&
    symbols.filter((n) => n.attack === active.attack).reduce((sum, n) => sum + n.span, 0) / division
  return (
    <>
      <div
        className={
          'score-grid rhythmic' +
          (complete ? '' : ' incomplete') +
          (steps.length > 8 ? ' long' : '') +
          (perBar >= 16 ? ' dense' : '') +
          (steps[0].chord ? ' with-chord' : '') +
          (counts || syllables ? ' captioned' : '') +
          (lyricsOn ? ' with-lyrics' : '')
        }
      >
        {bars.map((bar, b) => (
          <div className="bar" key={b} style={{ flex: Math.min(perBar, steps.length - b * perBar) }}>
            <div aria-hidden className="tab-label">
              <span>T</span>
              <span>A</span>
              <span>B</span>
            </div>
            {b === 0 && complete && (
              <div className="tab-meter" aria-label={beatsPerBar === 2 ? '二四拍' : '四四拍'}>
                <span>{beatsPerBar}</span>
                <span>4</span>
              </div>
            )}
            <div className="staff">
              <div aria-hidden className="lines">
                {strings.map((s) => (
                  <i key={s} />
                ))}
              </div>
              {bar.map((note, j) => {
                const { index, span, duration, attack, fromTie, toTie, beam, beam16 } = note
                const step = steps[index]
                const { notes, chord, technique } = steps[attack]
                const playing = note === active
                const value = values[duration]
                const techHint =
                  !fromTie && technique === 'arp'
                    ? '，琶音'
                    : !fromTie && technique === 'strum'
                      ? '，AM 技巧 / 扫弦'
                      : !fromTie && technique === 'slide'
                        ? '，滑音'
                        : !fromTie && technique === 'hammer'
                          ? '，击弦'
                          : ''
                const isRest = !!steps[attack].rest
                const isStrum = !isRest && !!steps[attack].stroke && technique !== 'strum'
                const strokeText =
                  isStrum && steps[attack].stroke === 'up'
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
                      (chord ? chord + ' 和弦，' : '') +
                      (isStrum ? strokeText.slice(1) : notes.map(loc).join(' 同时拨 ') + techHint) +
                      '，') +
                  value.name +
                  '，' +
                  value.beats +
                  (steps[attack].lyric ? '，歌词：' + steps[attack].lyric : '') +
                  (step.fermata ? '，延长音' : '')
                // 长音占满原有时长，品号仍在第一格的中心，后续拍点与播放器的网格严格对齐。
                const layout = {
                  flex: span,
                  '--span': span,
                  '--center': 50 / span + '%',
                  '--stem-string': Math.min(...notes.map((p) => p.string)),
                  '--max-string': Math.max(...notes.map((p) => p.string)),
                } as CSSProperties
                return (
                  <button
                    key={index}
                    data-beat={index + 1}
                    data-duration={duration}
                    data-span={span}
                    className={'beat' + (playing ? ' selected' : '')}
                    style={layout}
                    aria-pressed={playing}
                    aria-label={hint}
                    title={hint}
                    onClick={() => seek(attack)}
                  >
                    {(() => {
                      const label = steps[attack].chordLabel ?? chord
                      const prevLabel =
                        j > 0
                          ? (steps[bar[j - 1].attack].chordLabel ?? steps[bar[j - 1].attack].chord)
                          : undefined
                      return label && !fromTie && label !== prevLabel ? (
                        <b className="chord-name">{label}</b>
                      ) : null
                    })()}
                    {step.section && <b className="tab-section">{step.section}</b>}
                    {step.fermata && (
                      <span aria-hidden className="tab-fermata">
                        𝄐
                      </span>
                    )}
                    {!fromTie && !isStrum && technique === 'arp' && <ArpWave />}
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
                    <span className="beat-band" />
                    {!isRest && <Stem duration={duration} beam={beam} beam16={beam16} />}
                    {isRest ? (
                      <span className="tab-rest" aria-hidden>
                        <RestMark half={duration >= 4} />
                      </span>
                    ) : isStrum ? (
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
                    {lyricsOn && !fromTie && steps[attack].lyric && (
                      <span className={'tab-lyric' + (playing ? ' counting' : '')} aria-hidden>
                        {steps[attack].lyric}
                      </span>
                    )}
                    {counts &&
                      Array.from({ length: span }, (_, k) => {
                        const offset = (index + k) % perBar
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
                        const playing =
                          !peek && cursor >= b * perBar + item.at && cursor < b * perBar + nextAt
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
        ))}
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
            {hasLyrics && (
              <button aria-pressed={lyricsOn} onClick={() => setShowLyrics(!showLyrics)}>
                {lyricsOn ? '隐藏歌词' : '显示歌词'}
              </button>
            )}
            <button aria-pressed={counts} onClick={() => setPrefs({ ...prefs, tabCounts: !counts })}>
              {counts ? '隐藏拍数' : '显示拍数'}
            </button>
          </div>
        )}
      </div>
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
