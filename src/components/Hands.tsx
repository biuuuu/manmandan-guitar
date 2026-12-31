import { fingerGroups } from '../lib/chords'
import { equal, fingerOf, left, pluckingFingers, shapes, type Position, type ShapeName } from '../lib/music'
// 以手心朝向自己的视角绘制。镜像轮廓时单独计算指号横坐标，避免文字也被翻转。
const tips = [
  [125, 91],
  [91, 30],
  [65, 15],
  [39, 26],
  [13, 50],
]
function Palm({ side, active, held = [] }: { side: 'left' | 'right'; active: string[]; held?: string[] }) {
  const isLeft = side === 'left'
  const names = isLeft ? ['', '1', '2', '3', '4'] : ['p', 'i', 'm', 'a', '']
  return (
    <svg viewBox="0 0 142 161" aria-hidden="true" className="palm">
      <g transform={isLeft ? '' : 'translate(142 0) scale(-1 1)'}>
        <path
          d="M29 158L28 147Q10 133 9 110L4 53C3 39 22 38 23 52L28 88 28 28C28 13 48 13 49 27L51 80 54 16C55 1 76 1 76 16L76 79 81 31C82 16 102 17 102 33L98 100Q99 106 104 101L118 85C129 72 145 86 135 99L107 137Q99 147 88 150L86 158"
          fill="var(--panel)"
          stroke="#a88e79"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M25 95Q41 90 68 96M88 101Q66 103 65 137M17 72l6-1m10-14h10m17-10h10m17 11 9 1m17 48 8 7"
          stroke="#d5c4b6"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
      {tips.map(([x, y], i) => {
        const code = names[i]
        if (!code) return null
        const on = active.includes(code),
          keep = held.includes(code)
        return (
          <g
            key={i}
            data-finger={side + '-' + code}
            data-state={on ? 'active' : keep ? 'held' : 'idle'}
            transform={'translate(' + (isLeft ? x : 142 - x) + ' ' + y + ')'}
          >
            <circle
              r={on ? 13 : 11}
              fill={on ? '#b95129' : keep ? 'var(--positive)' : 'white'}
              stroke={on ? '#fdd3af' : keep ? '#c1e6d4' : 'var(--line-strong)'}
              strokeWidth={on ? 3 : 1.5}
            />
            <text
              y="5.4"
              fontSize="16"
              fontWeight="700"
              textAnchor="middle"
              fill={on || keep ? 'white' : 'var(--action)'}
            >
              {code}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
export function Hands({
  notes,
  chord,
  hold,
  kept,
}: {
  kept: Position[]
  notes: Position[]
  chord?: ShapeName
  hold?: boolean
}) {
  // 试弹和弦以外的音时解除原手形，避免把两个不同品位误画成横按。
  const held =
    chord && notes.every((n) => shapes[chord].some((p) => equal(n, p)))
      ? shapes[chord].filter((p) => p.fret)
      : kept
  // 泛音是在品丝上轻触，不能当成左手按弦指法。
  const pressed = notes.filter((p) => p.fret && !p.harmonic)
  // 同弦加按更高品时，低品上的另一根手指仍可以保留。
  const show = fingerGroups([
    ...held.filter((p) => !pressed.some((n) => n.string === p.string && n.fret <= p.fret)),
    ...pressed,
  ])
  const plucks = pluckingFingers(notes)
  return (
    <div className="hands">
      <div>
        <Palm
          side="left"
          active={hold ? [] : pressed.map((p) => String(fingerOf(p)))}
          held={(hold ? [...held, ...pressed] : held).map((p) => String(fingerOf(p)))}
        />
        <div>
          <b>左手 · {notes.some((p) => p.harmonic) ? '轻触' : '按弦'}</b>
          {show.length ? (
            show.map((f) => (
              <span key={f.finger}>
                {left[f.finger]}　{f.where}
              </span>
            ))
          ) : notes.some((p) => p.harmonic) ? (
            <span>轻触第 12 品品丝上方，不要按下</span>
          ) : notes.some((p) => p.unknownFret) ? (
            <span>原谱未标品位</span>
          ) : (
            <span>空弦，手指放松</span>
          )}
        </div>
      </div>
      <div>
        <Palm side="right" active={hold ? [] : plucks.map((p) => p.code)} />
        <div>
          <b>右手 · {hold ? '延音' : notes.length === 2 ? '同时拨' : notes.length > 2 ? '轻扫弦' : '拨弦'}</b>
          {hold ? (
            <span>让上一个音继续响</span>
          ) : notes.length > 2 ? (
            <span>从 {notes[0].string} 弦扫到 1 弦</span>
          ) : (
            plucks.map((p) => (
              <span key={p.string}>
                {p.code}　拨 {p.string} 弦
              </span>
            ))
          )}
        </div>
      </div>
      <small>手心朝自己　·　橙色是当前动作，绿色是保持按住</small>
    </div>
  )
}
