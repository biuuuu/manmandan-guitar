import { useState } from 'react'
import type { LoopRange } from '../lib/practice'
import type { Player } from '../hooks/player'

export function LoopPanel({
  player,
  legacy,
  first,
  last,
  tempo,
  apply,
}: {
  player: Player
  legacy: boolean
  first: number
  last: number
  tempo: number
  apply: (value: LoopRange | null) => void
}) {
  const total = player.measures.length
  const [draft, set] = useState<LoopRange>(
    () => player.loop ?? { first, last, every: 0, increment: 5, ceiling: Math.min(140, tempo + 30) },
  )
  // 选区使用完整曲目的小节编号，即使翻页也不改变起止点。
  const barOptions = Array.from({ length: total }, (_, i) => (
    <option key={i} value={i + 1}>
      {i + 1}
    </option>
  ))
  return (
    <form
      className="bubble loop-panel"
      onSubmit={(ev) => {
        ev.preventDefault()
        apply(draft.every ? { ...draft, ceiling: Math.max(tempo, draft.ceiling) } : draft)
      }}
    >
      <strong>循环练习</strong>
      <div className="loop-quick">
        <button type="button" onClick={() => set({ ...draft, first, last })}>
          当前谱页
        </button>
        <button type="button" onClick={() => set({ ...draft, first: 1, last: total })}>
          全部小节
        </button>
      </div>
      <div className="range-line">
        <label>
          从
          <select
            aria-label="起始小节"
            value={draft.first}
            onChange={(e) =>
              set({ ...draft, first: +e.target.value, last: Math.max(+e.target.value, draft.last) })
            }
          >
            {barOptions}
          </select>
        </label>
        <label>
          到
          <select
            aria-label="结束小节"
            value={draft.last}
            onChange={(e) =>
              set({ ...draft, last: +e.target.value, first: Math.min(+e.target.value, draft.first) })
            }
          >
            {barOptions}
          </select>
          小节
        </label>
      </div>
      <label>
        <input
          type="checkbox"
          checked={!!draft.every}
          onChange={(e) =>
            set({ ...draft, every: e.target.checked ? 5 : 0, ceiling: Math.max(tempo, draft.ceiling) })
          }
        />
        自动提速
      </label>
      {draft.every > 0 && (
        <>
          <label>
            每
            <select
              aria-label="提速间隔"
              value={draft.every}
              onChange={(e) => set({ ...draft, every: +e.target.value })}
            >
              {[1, 2, 3, 4, 5, 8, 10].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            遍加
            <select
              aria-label="提速幅度"
              value={draft.increment}
              onChange={(e) => set({ ...draft, increment: +e.target.value })}
            >
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            BPM
          </label>
          <label>
            从 {tempo} 提到
            <select
              aria-label="提速上限"
              value={Math.max(tempo, draft.ceiling)}
              onChange={(e) => set({ ...draft, ceiling: +e.target.value })}
            >
              {Array.from({ length: 141 - tempo }, (_, i) => (
                <option key={i}>{i + tempo}</option>
              ))}
            </select>
            BPM
          </label>
        </>
      )}
      <div className="loop-submit">
        {(player.loop || legacy) && (
          <button type="button" onClick={() => apply(null)}>
            关闭循环
          </button>
        )}
        <button type="submit" className="primary">
          应用循环
        </button>
      </div>
    </form>
  )
}
