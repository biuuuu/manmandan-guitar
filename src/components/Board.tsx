import { ToggleButton } from '@heroui/react'
import { catalog, nameStyle, stringName } from '../lib/chords'
import type { ChordGrip } from '../lib/fretting'
import { Hands } from './Hands'
import { Open3D, Viewer3D } from '../features/guitar3d/Toggle3D'
import type { Player } from '../hooks/player'
import { useState, useEffect, useRef, memo, type CSSProperties } from 'react'
import { Guitar, Hand, Music2, AudioLines, CornerUpLeft } from 'lucide-react'
import {
  fretRange,
  strings,
  pluckingFingers,
  left,
  pitch,
  sungName,
  equal,
  loc,
  fingerOf,
  shapes,
  type ShapeName,
  type Position,
} from '../lib/music'

const displayModes = ['指法', '音名', '唱名', '简谱'] as const
export type Display = (typeof displayModes)[number]

const syllableFor = (note: Position, chord?: ShapeName, capo = 0) =>
  chord && !capo ? sungName(stringName(chord, note)) : pitch(note, capo).syllable
export function Tabs<T extends string>({
  items,
  value,
  set,
  label,
}: {
  items: readonly T[]
  value: T
  set: (n: T) => void
  label: string
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map((tab) => (
        <ToggleButton
          key={tab}
          id={tab}
          size="sm"
          variant="ghost"
          isSelected={tab === value}
          aria-pressed={tab === value}
          onChange={() => set(tab)}
        >
          {tab}
        </ToggleButton>
      ))}
    </div>
  )
}

const Wood = memo(function Wood() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    // 用固定种子的多层噪声模拟木纹。只在挂载时生成一次，播放时不重绘纹理。
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const w = canvas.width,
      h = canvas.height,
      image = ctx.createImageData(w, h)
    let seed = 3725
    function random() {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const gray = Array.from({ length: 4096 }, () => random() - 0.5)
    function grain(y: number) {
      const a = Math.floor(y),
        t = y - a
      return (1 - t) * gray[a & 4095] + t * gray[(a + 1) & 4095]
    }
    for (let x = 0; x < w; x++) {
      const dx = 5 * Math.sin(x * 0.0046) + 10 * Math.sin(x * 0.0012)
      for (let y = 0; y < h; y++) {
        const row = y + dx + Math.sin(x * 0.009 + y * 0.024) * 1.8 + 2 * Math.sin(y * 0.004 + x * 0.007)
        const shade =
          grain(row * 0.089) * 23 +
          grain(row * 0.47) * 17 +
          grain(row * 1.6) * 14 +
          grain(x * 0.008 + row * 0.9) * 11 +
          (random() - 0.5) * 13 +
          5.5 * Math.sin(x * 0.008 + y * 0.043)
        const n = (y * w + x) * 4
        image.data[n] = 91 + shade
        image.data[n + 1] = 53 + shade * 0.77
        image.data[n + 2] = 36 + shade * 0.56
        image.data[n + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  }, [])
  return <canvas aria-hidden="true" width="1700" height="370" ref={ref} />
})

export function NumberNote({ note, capo }: { note: Position; capo?: number }) {
  const t = pitch(note, capo)
  return (
    <span className="numbered">
      {t.number}
      <span>{'•'.repeat(Math.max(0, 4 - t.octave))}</span>
    </span>
  )
}
type Props = {
  notes: Position[]
  marks: Position[]
  mode: Display
  setMode: (v: Display) => void
  onPluck: (p: Position) => void
  chord?: ShapeName
  grip?: ChordGrip
  startNote?: Position
  resetPeek?: () => void
  all?: boolean
  hold?: boolean
  kept?: Position[]
  maxFret?: number
  capo?: number
  showFrets?: boolean
  collapsible?: boolean
  phoneBoard?: boolean
  expandBoard?: () => void
  player?: Player
}
export function Board({
  notes,
  marks,
  mode,
  setMode,
  onPluck,
  chord,
  grip,
  startNote,
  resetPeek,
  all,
  hold,
  kept = [],
  maxFret = 5,
  capo,
  showFrets,
  collapsible = false,
  phoneBoard,
  expandBoard,
  player,
}: Props) {
  // 分享练习视图时可直接打开 3D，不改写平时使用的指板偏好。
  const [three, show3D] = useState(() => new URLSearchParams(window.location.search).get('view') === '3d')
  const [localFolded, fold] = useState(() => {
    if (three) return false
    try {
      return collapsible && localStorage.getItem('manmandan:folded') === '1'
    } catch {
      return false
    }
  })
  const folded = phoneBoard === undefined ? localFolded : !phoneBoard
  function toggleBoard() {
    fold(!folded)
    try {
      localStorage.setItem('manmandan:folded', folded ? '0' : '1')
    } catch {
      /* 无存储权限时保持本页选择。 */
    }
  }
  function open3D() {
    if (folded) {
      if (expandBoard) expandBoard()
      else toggleBoard()
    }
    show3D(true)
  }
  const [hands, showHands] = useState(false)
  if (three && player && !folded)
    return (
      <section className={'card board-card' + (collapsible ? ' playing-board' : '')}>
        <Viewer3D
          player={player}
          close={() => show3D(false)}
          collapse={collapsible && phoneBoard === undefined ? toggleBoard : undefined}
        />
      </section>
    )
  const high = notes[0]
  const low = notes.length === 2 ? notes[1] : undefined
  const hasUnknownFret = notes.some((note) => note.unknownFret)
  const tone = high && !hasUnknownFret ? pitch(high, capo) : undefined
  // 和弦中的空弦只代表这一根不用按，已经摆好的其他手指仍然留在原位。
  const chordTones = chord && shapes[chord]
  const rootNotes = chord ? catalog[chord].rootNotes : []
  const inShape = high && chordTones?.some((p) => equal(p, high))
  const chordName = grip?.name ?? chord
  const guide = collapsible && !resetPeek && chordName
  const plucks = pluckingFingers(notes)
  const staying = chordTones ? chordTones.filter((p) => p.fret) : kept
  const heldNames = showFrets
    ? ''
    : [...new Set(staying.map(fingerOf))]
        .sort()
        .map((finger) => left[finger])
        .join('、')
  const info =
    !tone || showFrets
      ? [
          {
            label: '弦位',
            value: high ? notes.map(loc).join('、') : '休止',
            suffix: '',
            icon: <AudioLines />,
          },
        ]
      : notes.length > 2
        ? [
            { label: '位置', value: high.string + ' 弦到 1 弦', suffix: '', icon: <AudioLines /> },
            { label: '左手', value: '保持手形', suffix: '', icon: <Hand /> },
            { label: '右手', value: '依次拨响', suffix: '', icon: <Hand className="mirror" /> },
            {
              label: mode === '唱名' ? '唱名' : '组成音',
              value: [
                ...new Set(
                  notes.map((p) =>
                    mode === '唱名'
                      ? syllableFor(p, chord, capo)
                      : chord && !capo
                        ? stringName(chord, p)
                        : pitch(p, capo).name,
                  ),
                ),
              ].join(' '),
              suffix: '',
              icon: <Music2 />,
            },
          ]
        : [
            { label: '位置', value: loc(high), suffix: low ? '＋' + loc(low) : '', icon: <AudioLines /> },
            {
              label: '左手',
              value: high.harmonic
                ? '轻触第 12 品品丝'
                : low?.fret && high.fret
                  ? left[fingerOf(high)] + '＋' + left[fingerOf(low)]
                  : high.fret
                    ? left[fingerOf(high)]
                    : low?.fret
                      ? left[fingerOf(low)]
                      : inShape || kept.length
                        ? '保持手形'
                        : '不按弦',
              suffix: !high.harmonic && high.fret && !low?.fret ? '(' + fingerOf(high) + ')' : '',
              icon: <Hand />,
            },
            {
              label: '右手',
              value: hold ? '延音' : plucks.map((p) => p.name).join('＋'),
              suffix: hold ? '' : '(' + plucks.map((p) => p.code).join('+') + ')',
              icon: <Hand className="mirror" />,
            },
            {
              label: mode === '唱名' ? '唱名' : rootNotes.some((n) => equal(n, high)) ? '根音' : '音名',
              value:
                mode === '唱名'
                  ? syllableFor(high, chord, capo) + (low ? '＋' + syllableFor(low, chord, capo) : '')
                  : (chord && inShape && !capo ? stringName(chord, high) + tone.octave : tone.full) +
                    (low ? '＋' + pitch(low, capo).full : ''),
              suffix: low
                ? ''
                : mode === '唱名'
                  ? chord && inShape && !capo
                    ? stringName(chord, high) + tone.octave
                    : tone.full
                  : syllableFor(high, chord, capo),
              icon: <Music2 />,
            },
          ]
  return (
    <section
      className={'card board-card' + (collapsible ? ' playing-board' : '') + (folded ? ' folded' : '')}
    >
      {collapsible && (
        <div className="finger-readout">
          <div className="finger-position">
            <strong>
              {info[0].value}
              {info[0].suffix}
            </strong>
            {tone && notes.length === 1 && <em>{tone.full}</em>}
            {chordName && <strong className="grip-name">{nameStyle(chordName)}</strong>}
          </div>
          {!showFrets && info.length > 2 && (
            <span>
              {hold ? (
                '延音，保持手形'
              ) : high?.harmonic ? (
                '左手轻触第 12 品品丝正上方，不要按下；右手拨弦'
              ) : (
                <>
                  左手{info[1].value}
                  {high?.fret && notes.length === 1 ? '按弦' : ''}，右手{info[2].value}
                  {notes.length <= 2 ? '拨弦' : ''}
                </>
              )}
            </span>
          )}
          {hasUnknownFret && <span>原谱只标出拨弦，品位未标；此处试听不发声。</span>}
          {high?.harmonic && (
            <span>
              自然泛音：轻触第 12 品品丝正上方，不要按下，拨弦后松手。试听模拟音高，音色与实琴泛音不同。
            </span>
          )}
          {player && <Open3D open={open3D} />}
          {phoneBoard === undefined && (
            <button className="text-action" aria-expanded={!folded} onClick={toggleBoard}>
              {folded ? '展开指板' : '收起指板'}
            </button>
          )}
        </div>
      )}
      {!folded && (
        <>
          <div className="card-heading">
            <h2>
              <Guitar />
              互动指板{chord && <span className="chord-tag">{chord}</span>}
              {!!capo && <span className="chord-tag">夹第 {capo} 品</span>}
            </h2>
            {player && !collapsible && <Open3D open={open3D} />}
            {!showFrets && (
              <button
                className="text-action hand-switch"
                aria-label="双手指法"
                aria-expanded={hands}
                onClick={() => showHands(!hands)}
              >
                <Hand />
                <span>双手指法</span>
              </button>
            )}
            {resetPeek && (
              <button className="text-action reset-peek" onClick={resetPeek}>
                <CornerUpLeft />
                回到曲谱
              </button>
            )}
            {guide && (
              <div className="grip-key">
                <span className="grip-current">当前音</span>
                {staying.length > 0 && (
                  <span className="grip-stay">可留指{heldNames && ' · ' + heldNames}</span>
                )}
                {grip?.byFret && !staying.length && <span className="grip-reference">手形参考</span>}
                {mode === '指法' && <span>{showFrets ? '数字为品位' : '数字为指号'}</span>}
              </div>
            )}
            <Tabs label="指板标注" items={displayModes} value={mode} set={setMode} />
          </div>
          <Fretboard
            mode={mode}
            notes={notes}
            marks={marks}
            chord={chord}
            grip={grip}
            kept={kept}
            all={all}
            startNote={startNote}
            onPluck={onPluck}
            maxFret={maxFret}
            showFrets={showFrets}
            pitchOffset={capo}
          />
          {!collapsible && (
            <div className="note-readout">
              {info.map((item) => (
                <div key={item.label} className="reading">
                  {item.icon}
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                  {item.suffix && <small>{item.suffix}</small>}
                </div>
              ))}
            </div>
          )}
          {hands && high && !showFrets && <Hands notes={notes} chord={chord} hold={hold} kept={kept} />}
        </>
      )}
    </section>
  )
}

// 练习页和所有课程共用同一块指板。盲练时同时隐藏圆点、悬停提示和无障碍名称里的答案。
type FretboardProps = Pick<
  Props,
  'notes' | 'marks' | 'chord' | 'grip' | 'kept' | 'all' | 'startNote' | 'onPluck' | 'maxFret' | 'showFrets'
> & {
  mode: Display | '隐藏'
  pitchOffset?: number
}
export function Fretboard({
  notes,
  marks,
  chord,
  grip,
  kept = [],
  all,
  startNote,
  onPluck,
  mode,
  maxFret = 5,
  showFrets,
  pitchOffset = 0,
}: FretboardProps) {
  const frets = fretRange(maxFret)
  const extended = maxFret > 5
  const boardStyle = extended
    ? ({
        '--cols': `46px repeat(${maxFret}, minmax(40px, 1fr))`,
        minWidth: `${46 + maxFret * 40 + 25}px`,
      } as CSSProperties)
    : undefined
  const chordTones = grip?.positions ?? (chord && shapes[chord])
  const rootNotes = chord ? catalog[chord].rootNotes : []
  const inlays = [3, 5, 7, 9, 12, 15, 17, 19, 21]
  return (
    <div className={'instrument' + (extended ? ' extended' : '')} data-mode={mode} data-grip={grip?.name}>
      <div className="instrument-inner" style={boardStyle}>
        <div className="fret-numbers" aria-hidden="true">
          {frets.map((f) => (
            <span key={f} className={!f && pitchOffset ? 'capo-zero' : undefined}>
              {f ? f + ' 品' : pitchOffset ? '0 · 夹' + pitchOffset : '空弦'}
            </span>
          ))}
        </div>
        <div className="board">
          <div className="wood">
            <Wood />
            <div className="finish" />
          </div>
          <div className="wires" aria-hidden="true">
            {frets.map((f) => {
              // 指板从夹子开始数品，琴颈镶点仍落在真实品位上。
              const physicalFret = f + pitchOffset
              return (
                <span
                  className={
                    'fret fret-' +
                    f +
                    (f === maxFret ? ' fret-end' : '') +
                    (physicalFret === 12 ? ' double-dot' : '')
                  }
                  key={f}
                >
                  {f > 0 &&
                    inlays.includes(physicalFret) &&
                    (physicalFret === 12 ? (
                      <>
                        <i />
                        <i />
                      </>
                    ) : (
                      <i />
                    ))}
                </span>
              )
            })}
          </div>
          <div className="strings">
            {strings.map((s) => (
              <div
                key={s}
                className={'string-row' + (notes.some((n) => n.string === s) ? ' sounding' : '')}
                style={{ '--n': s } as CSSProperties}
              >
                <span className="string-id">{s}</span>
                <div className={'wire wire-' + s} />
                {frets.map((f) => {
                  const p = { string: s, fret: f }
                  const active = notes.find((v) => equal(v, p))
                  // 仅标出当前按法实际发声的根音，包括未按品的空弦。
                  const root = rootNotes.find((n) => equal(n, p))
                  const start = startNote && equal(startNote, p)
                  const keep = kept.find((v) => equal(v, p))
                  const mark =
                    keep ?? root ?? (start ? startNote : undefined) ?? marks.find((v) => equal(v, p))
                  const held = f > 0 && (!!keep || !!(chord && mark))
                  const pos = active ?? mark ?? p
                  const tone = pitch(p, pitchOffset)
                  const noteName =
                    chord && !pitchOffset && chordTones?.some((n) => equal(n, p))
                      ? stringName(chord, p)
                      : tone.name
                  const syllable = sungName(noteName)
                  const open = f === 0
                  // 已确定的手形只留当前可按的位置，空弦用空心圈表示，不算留指。
                  const shown =
                    grip && !grip.byFret
                      ? held || (open && mark && !notes.some((n) => n.string === s))
                      : mark || all || (mode === '唱名' && chordTones?.some((n) => equal(n, p)))
                  const muted =
                    !active &&
                    open &&
                    !!chordTones &&
                    !chordTones.some((n) => n.string === s) &&
                    !(grip && notes.some((n) => n.string === s))
                  const status = active ? (held ? '当前音，可留指' : '当前音') : held ? '可留指' : ''
                  return (
                    <button
                      key={f}
                      className={
                        'position' +
                        (active ? ' active' : muted ? ' muted' : held ? ' held' : shown ? ' ghost' : '') +
                        (open ? ' open' : '')
                      }
                      disabled={muted}
                      data-retain={held || undefined}
                      data-root={root?.string}
                      data-start={start ? s : undefined}
                      aria-description={
                        [status, root && '和弦根音', start && '起拨音'].filter(Boolean).join('，') ||
                        undefined
                      }
                      onClick={() => onPluck(pos)}
                      aria-label={
                        mode === '隐藏'
                          ? loc(p)
                          : muted
                            ? s + ' 弦不拨'
                            : loc(active ?? p) +
                              '，' +
                              noteName +
                              tone.octave +
                              (mode === '唱名' ? '，' + syllable : '')
                      }
                      aria-pressed={!!active}
                      title={
                        mode === '隐藏'
                          ? loc(p)
                          : muted
                            ? '这个和弦不拨此弦'
                            : loc(active ?? p) +
                              ' · ' +
                              noteName +
                              tone.octave +
                              ' · ' +
                              syllable +
                              (pitchOffset ? ' · 琴颈第 ' + (f + pitchOffset) + ' 品' : '') +
                              (root ? ' · 根音' : '') +
                              (status ? ' · ' + status : '') +
                              (start ? ' · 起拨' : '')
                      }
                    >
                      <span className="dot" data-wide={(mode === '唱名' && syllable.length > 2) || undefined}>
                        {muted ? (
                          '×'
                        ) : mode === '隐藏' ? (
                          active ? (
                            '?'
                          ) : (
                            '·'
                          )
                        ) : mode === '唱名' ? (
                          syllable
                        ) : mode === '音名' ? (
                          noteName
                        ) : mode === '简谱' ? (
                          <NumberNote note={p} capo={pitchOffset} />
                        ) : active?.harmonic ? (
                          '泛'
                        ) : // 原谱只给出品位时，显示品号，避免把高把位误标为小指。
                        showFrets ? (
                          f
                        ) : (
                          fingerOf(pos)
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
