import { useMemo, useState } from 'react'
import { AppSelect } from './ui/AppSelect'
import type { LoopRange } from '../lib/practice'
import type { Player } from '../hooks/player'

const everyOptions = [1, 2, 3, 4, 5, 8, 10].map((n) => ({ value: String(n), label: String(n) }))
const incrementOptions = [1, 2, 3, 5, 10].map((n) => ({ value: String(n), label: String(n) }))

export function LoopPanel({
  player,
  legacy,
  current,
  first,
  last,
  tempo,
  apply,
}: {
  player: Player
  legacy: boolean
  current?: number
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
  const barOptions = useMemo(
    () => Array.from({ length: total }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
    [total],
  )
  const ceilingOptions = useMemo(
    () =>
      Array.from({ length: 141 - tempo }, (_, i) => ({
        value: String(i + tempo),
        label: String(i + tempo),
      })),
    [tempo],
  )
  return (
    <form
      className="bubble loop-panel"
      onSubmit={(ev) => {
        ev.preventDefault()
        apply(draft.every ? { ...draft, ceiling: Math.max(tempo, draft.ceiling) } : draft)
      }}
    >
      {!current && <strong>循环练习</strong>}
      <div className="loop-quick">
        {current && (
          <button type="button" onClick={() => set({ ...draft, first: current, last: current })}>
            当前小节
          </button>
        )}
        <button type="button" onClick={() => set({ ...draft, first, last })}>
          {current ? '当前分段' : '当前谱页'}
        </button>
        <button type="button" onClick={() => set({ ...draft, first: 1, last: total })}>
          全部小节
        </button>
      </div>
      <div className="range-line">
        <label>
          从
          <AppSelect
            compact
            label="起始小节"
            value={String(draft.first)}
            options={barOptions}
            popoverClassName="max-h-[220px] overflow-y-auto"
            onChange={(v) => {
              const n = Number(v)
              set({ ...draft, first: n, last: Math.max(n, draft.last) })
            }}
          />
        </label>
        <label>
          到
          <AppSelect
            compact
            label="结束小节"
            value={String(draft.last)}
            options={barOptions}
            popoverClassName="max-h-[220px] overflow-y-auto"
            onChange={(v) => {
              const n = Number(v)
              set({ ...draft, last: n, first: Math.min(n, draft.first) })
            }}
          />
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
            <AppSelect
              compact
              label="提速间隔"
              value={String(draft.every)}
              options={everyOptions}
              popoverClassName="max-h-[220px] overflow-y-auto"
              onChange={(v) => set({ ...draft, every: Number(v) })}
            />
            遍加
            <AppSelect
              compact
              label="提速幅度"
              value={String(draft.increment)}
              options={incrementOptions}
              popoverClassName="max-h-[220px] overflow-y-auto"
              onChange={(v) => set({ ...draft, increment: Number(v) })}
            />
            BPM
          </label>
          <label>
            从 {tempo} 提到
            <AppSelect
              compact
              label="提速上限"
              value={String(Math.max(tempo, draft.ceiling))}
              options={ceilingOptions}
              popoverClassName="max-h-[220px] overflow-y-auto"
              onChange={(v) => set({ ...draft, ceiling: Number(v) })}
            />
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
