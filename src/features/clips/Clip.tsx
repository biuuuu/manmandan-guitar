import { Button, Input } from '@heroui/react'
import { useState } from 'react'
import { Music, Plus, Trash2, Undo2, Check, PencilLine } from 'lucide-react'
import { Board, type Display } from '../../components/Board'
import { AppSelect } from '../../components/ui/AppSelect'
import { Modal } from '../guide/Guide'
import { WaitBar } from '../tuner/Tuner'
import { Score } from '../../components/Score'
import { type Lesson, type Position, type Step } from '../../lib/music.ts'
import type { Player, Prefs } from '../../hooks/player'

// 自录片段只存手动输入的弦、品和节拍，不需要录音。播放时沿用课堂的时钟和指板。
export type Clip = { id: string; title: string; division: 1 | 2; steps: Step[] }
export const blankClip = (n: number): Clip => ({
  id: 'clip-' + Date.now(),
  title: '练习片段 ' + n,
  division: 2,
  steps: [],
})
export function clipLesson(clip: Clip): Lesson {
  return { ...clip, intro: '', guide: [], tip: '', target: '', tempo: 48 }
}
type Props = {
  browse: () => void
  clips: Clip[]
  index: number
  replace: (next: Clip[], index: number) => void
  player: Player
  mode: Display
  setMode: (m: Display) => void
  touch: () => void
  prefs: Prefs
  setPrefs: (prefs: Prefs) => void
  tempo: number
  setTempo: (v: number) => void
  help: () => void
  lesson: Lesson
}
export function ClipStudio({
  browse,
  clips,
  index,
  replace,
  player,
  mode,
  setMode,
  touch,
  prefs,
  setPrefs,
  tempo,
  setTempo,
  help,
  lesson,
}: Props) {
  const clip = clips[index]
  const { steps, division } = clip
  const [editing, setEditing] = useState(!steps.length)
  const [deleting, setDeleting] = useState(false)
  const [bass, setBass] = useState(0)
  const [renaming, setRenaming] = useState(false)
  const limit = 8 * division
  const selected = steps[player.cursor]
  const full = steps.length >= limit

  function patch(data: Partial<Clip>) {
    if ((data.steps || data.division) && player.loop) player.chooseLoop(null)
    replace(
      clips.map((v, i) => (i === index ? { ...v, ...data } : v)),
      index,
    )
  }
  function change(next: Clip[], n: number) {
    player.chooseLoop(null)
    player.jump(0)
    setRenaming(false)
    setBass(0)
    setEditing(!next[n].steps.length)
    replace(next, n)
  }
  function input(p: Position) {
    touch()
    if (!editing || full || player.running) {
      player.explore(p)
      return
    }
    const notes = [p]
    // 限制为一根高音和一根空弦低音，避免同弦双音或拇指同时拨两根弦。
    if (bass && p.string > 3) return
    if (bass) notes.push({ string: bass, fret: 0 })
    player.pause()
    player.sound(notes)
    patch({ steps: [...steps, { notes }] })
    setBass(0)
    if (steps.length + 1 === limit) {
      setEditing(false)
      player.jump(0)
    } else player.jump(steps.length)
  }
  function undo() {
    player.pause()
    patch({ steps: steps.slice(0, -1) })
    player.jump(Math.max(0, steps.length - 2))
    setEditing(true)
  }
  const begin = () => {
    if (editing) {
      setEditing(false)
      player.jump(0)
      setBass(0)
    }
    player.toggle()
  }
  const active = player.peek ? [player.peek] : (selected?.notes ?? [{ string: 2, fret: 1 }])
  return (
    <div className={'studio ' + (editing ? 'writing' : 'listening')}>
      <button className="text-action clip-back" onClick={browse}>
        ‹　返回曲库
      </button>
      <div className="page-intro">
        <Music />
        <div>
          <h1>我的片段</h1>
          <p>
            {editing
              ? '录入中 · 依次点指板添加音符，自动保存在本机。'
              : '试听中 · 点谱逐音听，或按播放键连起来听。'}
          </p>
        </div>
      </div>
      <div className="clip-tools">
        {renaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setRenaming(false)
            }}
          >
            <Input
              autoFocus
              aria-label="片段名称"
              placeholder="片段名称"
              maxLength={28}
              value={clip.title}
              onChange={(e) => patch({ title: e.target.value })}
              className="bg-surface border-border h-9 rounded-[10px] border px-3 text-[14px] shadow-none"
            />
            <button className="tool" aria-label="完成命名">
              <Check />
            </button>
          </form>
        ) : (
          <>
            <AppSelect
              label="切换片段"
              value={clip.id}
              onChange={(id) =>
                change(
                  clips,
                  clips.findIndex((c) => c.id === id),
                )
              }
              options={clips.map((c) => ({ value: c.id, label: c.title.trim() || '未命名片段' }))}
              className="w-auto min-w-[140px]"
            />
            <button
              className="tool"
              aria-label="修改片段名称"
              title="修改片段名称"
              onClick={() => setRenaming(true)}
            >
              <PencilLine />
            </button>
          </>
        )}
        <button
          className="tool"
          aria-label="移除片段"
          title="移除片段"
          onClick={() => {
            player.pause()
            setDeleting(true)
          }}
        >
          <Trash2 />
        </button>
        <Button
          variant="primary"
          className="primary"
          onPress={() => change([...clips, blankClip(clips.length + 1)], clips.length)}
        >
          <Plus />
          新片段
        </Button>
      </div>
      <div className="clip-edit">
        <strong>{editing ? '录入' : '试听'}</strong>
        <AppSelect
          label="每列时值"
          value={String(division)}
          compact
          onChange={(val) => {
            player.pause()
            patch({ division: +val as 1 | 2 })
          }}
          options={[
            { value: '2', label: '一拍两音' },
            { value: '1', label: '一拍一音', disabled: steps.length > 8 },
          ]}
        />
        <span>
          {steps.length} / {limit} 列
        </span>
        <button className="text-action" disabled={steps.length === 0} onClick={undo}>
          <Undo2 />
          撤回末音
        </button>
        <button
          className="text-action edit-status"
          disabled={full || steps.length === 0}
          onClick={() => {
            player.pause()
            player.jump(0)
            setBass(0)
            setEditing(!editing)
          }}
        >
          {full ? '已录满' : editing ? '结束录入' : '继续录入'}
        </button>
      </div>
      {editing && (
        <div className="clip-cells" aria-label="已录入的音">
          {Array.from({ length: limit }, (_, i) => (
            <button
              key={i}
              disabled={i >= steps.length}
              aria-current={i === player.cursor && !!steps[i] ? 'step' : undefined}
              onClick={() => player.seek(i)}
            >
              {steps[i]?.notes.map((p) => p.fret).join('+') ?? '·'}
            </button>
          ))}
        </div>
      )}
      {editing && !full && (
        <div className="bass-tools">
          下一音
          {[0, 6, 5, 4].map((s) => (
            <button key={s} aria-pressed={bass === s} onClick={() => setBass(s)}>
              {s ? '＋' + s + ' 弦' : '单音'}
            </button>
          ))}
          <span>
            {bass
              ? '点 1、2、3 弦，和低音空弦同时拨响。'
              : '点击指板，添加第 ' + (steps.length + 1) + ' 个音。'}
          </span>
        </div>
      )}
      <Board
        mode={mode}
        setMode={setMode}
        notes={active}
        marks={steps.flatMap((s) => s.notes)}
        all={editing}
        onPluck={input}
        resetPeek={player.peek ? () => player.seek(player.cursor) : undefined}
      />
      {steps.length > 0 ? (
        <Score
          key={clip.id}
          lesson={lesson}
          tempo={tempo}
          setTempo={setTempo}
          player={{
            ...player,
            toggle: begin,
            seek: (i, l) => {
              touch()
              player.seek(i, l)
            },
          }}
          prefs={prefs}
          setPrefs={setPrefs}
          help={help}
        />
      ) : (
        <div className="card explorer-info">
          先试试点 2 弦 1 品，再点 2 弦 3 品。每点一次，六线谱就会多一列。
        </div>
      )}
      {!!steps.length && !editing && <WaitBar lesson={lesson} player={player} />}
      {deleting && (
        <Modal title="移除这个片段？" close={() => setDeleting(false)}>
          <p>移除后无法恢复「{clip.title || '未命名片段'}」。其他片段不受影响。</p>
          <div className="confirm-row">
            <button className="mark" onClick={() => setDeleting(false)}>
              保留
            </button>
            <Button
              variant="primary"
              className="primary"
              onPress={() => {
                const rest = clips.filter((c) => c.id !== clip.id)
                change(rest.length ? rest : [blankClip(1)], 0)
                setDeleting(false)
              }}
            >
              确认移除
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
