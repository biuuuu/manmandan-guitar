import { catalog } from '../lib/chords'
import { loc, strings, type ShapeName } from '../lib/music'

export function Diagram({
  name,
  active,
  markStart,
}: {
  name: ShapeName
  active?: number
  markStart?: boolean
}) {
  const { notes, fingers, rootName, rootNotes, startNote } = catalog[name]
  const start = markStart ? startNote.string : undefined
  const count = Math.max(4, ...notes.map((p) => p.fret))
  const x = (s: number) => 14 + (6 - s) * 20.4
  const y = (f: number) => 10.5 + 21 * f
  return (
    <svg
      className="chord-diagram"
      viewBox={'0 0 130 ' + ((start ? 35 : 27) + 21 * count)}
      role="img"
      aria-label={
        name +
        ' 左手按法，左侧是 6 弦，' +
        fingers.map((f) => f.label).join('，') +
        '。根音 ' +
        rootName +
        ' 在 ' +
        rootNotes.map(loc).join('、') +
        (start ? '。本练习从 ' + loc(startNote) + ' 起拨' : '')
      }
    >
      {!!active && <rect x={x(active) - 8} y="1" height={22 + 21 * count} width="16" rx="8" fill="#ffeddb" />}
      {Array.from({ length: count + 1 }, (_, n) => (
        <path key={n} d={'M14 ' + (21 + 21 * n) + 'h102'} stroke="var(--staff)" strokeWidth={n ? 1.1 : 3.5} />
      ))}
      {strings.map((s) => (
        <path
          key={s}
          d={'M' + x(s) + ' 21v' + 21 * count}
          stroke={s === active ? '#e37235' : s === start ? '#bc831e' : 'var(--gray)'}
          strokeWidth={s === active || s === start ? 2.4 : 0.7 + s * 0.15}
        />
      ))}
      {start && (
        <path data-start={start} d={'M' + x(start) + ' ' + (23 + 21 * count) + 'l6 10h-12z'} fill="#bc831e" />
      )}
      {fingers
        .filter((f) => f.barre)
        .map((f) => (
          <path
            key={f.finger}
            className="barre-line"
            d={'M' + x(f.start) + ' ' + y(f.fret) + 'H' + x(f.end)}
            stroke="var(--action)"
            strokeWidth="14"
            strokeLinecap="round"
          />
        ))}
      {strings.map((s) => {
        const p = notes.find((n) => n.string === s)
        const root = rootNotes.some((n) => n.string === s)
        // 空弦仍用空心圆，按弦仍用左手指号。蓝色外圈单独表示根音，播放时也不消失。
        if (p?.fret === 0 && root)
          return (
            <g key={s} data-root={s} transform={'translate(' + x(s) + ' 9)'}>
              <circle r="7.6" fill="#fff" stroke="var(--root-tone)" strokeWidth="1.8" />
              <circle
                r="4.2"
                fill="none"
                stroke={s === active ? '#dd6429' : 'var(--root-tone)'}
                strokeWidth="1.8"
              />
            </g>
          )
        return !p?.fret ? (
          <text
            key={s}
            x={x(s)}
            y="13"
            textAnchor="middle"
            fontSize="14"
            fontWeight="550"
            fill={s === active ? '#cd561b' : 'var(--soft-ink)'}
          >
            {p ? '○' : '×'}
          </text>
        ) : (
          <g key={s} data-root={root ? s : undefined} transform={'translate(' + x(s) + ' ' + y(p.fret) + ')'}>
            {root && <circle r="9.3" fill="white" stroke="var(--root-tone)" strokeWidth="1.6" />}
            <circle
              r={root ? 7.5 : 9.1}
              fill={s === active ? '#e37235' : root ? 'var(--root-tone)' : 'var(--action)'}
            />
            <text textAnchor="middle" fill="white" y="4.4" fontSize="13" fontWeight="600">
              {p.finger}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
