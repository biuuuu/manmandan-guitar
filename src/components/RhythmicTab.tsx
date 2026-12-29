import type { CSSProperties } from 'react'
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

// 符干从最高的音向下穿过谱线。两个八分音符共用一条符杠，单独出现时改画符尾。
function Stem({ duration, beam }: { duration: Duration; beam?: Beam }) {
  if (duration === 8) return null
  return (
    <>
      <span aria-hidden className={'rhythm-stem' + (duration === 4 || duration === 6 ? ' half' : '')} />
      {beam === 'start' && <span aria-hidden className="tab-beam" />}
      {beam === 'flag' && (
        <svg aria-hidden className="tab-flag" viewBox="0 0 13 21">
          <path d="M0 21 C2 15 13 13 9 0 C17 13 5 18 1 21Z" />
        </svg>
      )}
    </>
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
  const bars = notate(lesson)
  const crosses = tabStyleFor(lesson, prefs.tabStyle) === '和弦 × 谱'
  const counts = prefs.tabCounts && !syllables
  const complete = steps.length % (division * 4) === 0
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
          (steps[0].chord ? ' with-chord' : '') +
          (counts || syllables ? ' captioned' : '')
        }
      >
        {bars.map((bar, b) => (
          <div
            className="bar"
            key={b}
            style={{ flex: Math.min(4 * division, steps.length - b * 4 * division) }}
          >
            <div aria-hidden className="tab-label">
              <span>T</span>
              <span>A</span>
              <span>B</span>
            </div>
            {b === 0 && complete && (
              <div className="tab-meter" aria-label="四四拍">
                <span>4</span>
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
                const { index, span, duration, attack, fromTie, toTie, beam } = note
                const { notes, chord } = steps[attack]
                const playing = note === active
                const value = values[duration]
                const hint =
                  (fromTie ? '延音，不再拨弦。点此试听起音。' : '') +
                  (chord ? chord + ' 和弦，' : '') +
                  notes.map(loc).join(' 同时拨 ') +
                  '，' +
                  value.name +
                  '，' +
                  value.beats
                // 长音占满原有时长，品号仍在第一格的中心，后续拍点与播放器的网格严格对齐。
                const layout = {
                  flex: span,
                  '--span': span,
                  '--center': 50 / span + '%',
                  '--stem-string': Math.min(...notes.map((p) => p.string)),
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
                    {chord && !fromTie && (j === 0 || chord !== steps[index - 1].chord) && (
                      <b className="chord-name">{chord}</b>
                    )}
                    <span className="beat-band" />
                    <Stem duration={duration} beam={beam} />
                    {notes.map((p) => (
                      <span
                        key={p.string}
                        className="tab-mark"
                        data-string={p.string}
                        style={{ '--string': p.string } as CSSProperties}
                      >
                        <span className="tab-number" data-fret={p.fret}>
                          {crosses ? '×' : p.fret}
                        </span>
                        {(duration === 3 || duration === 6) && <span aria-hidden className="tab-dot" />}
                        {toTie && <Tie />}
                      </span>
                    ))}
                    {syllables && (
                      <span className={'beat-label' + (playing ? ' counting' : '')}>
                        {pitch(notes[0]).syllable}
                      </span>
                    )}
                    {counts &&
                      Array.from({ length: span }, (_, k) => {
                        const offset = (index + k) % (division * 4)
                        return (
                          <span
                            key={k}
                            className={'beat-label' + (playing && cursor === index + k ? ' counting' : '')}
                            style={{ left: ((k + 0.5) * 100) / span + '%' }}
                          >
                            {offset % division ? '&' : offset / division + 1}
                          </span>
                        )
                      })}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="rhythm-readout">
        {label ? (
          <span>
            <b>{label.name}</b> · {label.beats}
            {steps[cursor].hold ? ' · 延音，不再拨弦' : tiedBeats && ' · 连起来共 ' + tiedBeats + ' 拍'}
          </span>
        ) : (
          <span>点谱试听并查看时值</span>
        )}
        {crosses && <span>按住上方和弦，拨 × 所在的弦</span>}
        {!syllables && (
          <button aria-pressed={counts} onClick={() => setPrefs({ ...prefs, tabCounts: !counts })}>
            {counts ? '隐藏拍数' : '显示拍数'}
          </button>
        )}
      </div>
    </>
  )
}

// 读谱图例沿用谱面本身的符号，避免与通用乐谱字体的二分音符写法混淆。
export function RhythmKey() {
  return (
    <div className="rhythm-key">
      {([2, 1, 4, 8, 3, 6] as const).map((d) => (
        <div key={d}>
          <span className="key-symbol" aria-hidden>
            <span className="tab-number">0</span>
            <Stem duration={d} beam={d === 1 ? 'start' : undefined} />
            {d === 1 && (
              <span className="key-second">
                <span className="tab-number">0</span>
                <Stem duration={1} />
              </span>
            )}
            {(d === 3 || d === 6) && <span className="tab-dot" />}
          </span>
          <span>
            {values[d].name}
            <small>
              {d === 1 ? '每音' : ''}
              {values[d].beats}
            </small>
          </span>
        </div>
      ))}
    </div>
  )
}
