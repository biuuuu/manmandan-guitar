import { useState } from 'react'
import { Check, CircleHelp, Mic, Volume2, Music2, Square } from 'lucide-react'
import { catalog, nameStyle, stringName } from '../../lib/chords'
import { loc, pitch, strings, type Position, type ShapeName } from '../../lib/music'
import type { Player } from '../../hooks/player'
import { nearestNote, centsBetween } from '../../lib/listening'

const stringOrder = [...strings].reverse()
type SoundProps = {
  name: ShapeName
  player: Player
  touch: () => void
  check?: boolean
  hint?: string
  step?: Position
}
export function ChordSounds({ name, player, touch, check, step, hint }: SoundProps) {
  const { notes, rootName, rootNotes, startNote, type, label } = catalog[name]
  const [explaining, explain] = useState(false)
  const { preview, mic, cursor, completed } = player
  const examining = check && mic.active
  const active = preview?.pos ?? (examining ? notes[cursor] : step)
  const activeRoot = rootNotes.some((n) => n.string === active?.string)
  const passed = check && (completed || examining) ? (completed ? notes.length : cursor) : 0
  const hz = mic.value.hz
  const wrong = examining && active && hz > 0 && Math.abs(centsBetween(hz, pitch(active).frequency)) > 40
  function play(kind: 'down' | 'slow' | 'single', p?: Position) {
    touch()
    void player.previewChord(p ? [p] : notes, kind)
  }
  function verify() {
    touch()
    if (!mic.active) player.jump(0)
    player.follow()
  }
  function instruction() {
    // 麦克风检查需要先提示目标音和误差，普通试听则提示当前弦属于哪个八度。
    if (check && mic.error) return mic.error
    if (player.muted && !examining) return '当前静音，请在「练习设置」里调高练习音量。'
    if (check && mic.status === 'asking') return '请允许使用麦克风。'
    if (examining && active) {
      const target = loc(active) + ' · ' + stringName(name, active) + (activeRoot ? '（根音）' : '')
      return (
        passed +
        ' / ' +
        notes.length +
        '　请拨 ' +
        target +
        (wrong ? '，听到 ' + nearestNote(hz).full : '，其余弦先止音。')
      )
    }
    if (check && completed) return '全部 ' + notes.length + ' 根目标弦的音高已通过，听听有没有杂音。'
    if (active) {
      const note = stringName(name, active) + pitch(active).octave
      return (
        (player.running || preview ? '正在拨 ' : '当前音 ') +
        loc(active) +
        ' · ' +
        note +
        (active.string === startNote.string
          ? activeRoot
            ? ' · 起拨根音'
            : ' · 起拨音'
          : activeRoot
            ? ' · 根音'
            : '')
      )
    }
    if (hint) return hint
    if (rootNotes.length > 1)
      return (
        rootNotes.map((n) => n.string).join('、') +
        ' 弦都是 ' +
        rootName +
        '，先用拇指拨 ' +
        startNote.string +
        ' 弦。'
      )
    return '点蓝色弦号听根音，再听整个和弦。'
  }
  return (
    <div className="chord-sounds">
      <div className="root-row">
        <button
          className="root-listen"
          onClick={() => play('single', rootNotes[0])}
          aria-label={'听根音 ' + rootName}
          title={'试听根音 ' + rootName + ' · ' + loc(rootNotes[0])}
        >
          <Volume2 />
          根音 {rootName}
        </button>
        <span>先拨 {loc(startNote)}</span>
        <button
          className="text-action"
          onClick={() => explain(!explaining)}
          aria-expanded={explaining}
          aria-controls="root-guide"
        >
          <CircleHelp />
          {explaining ? '收起说明' : '什么是根音？'}
        </button>
      </div>
      <div id="root-guide" className="root-guide" hidden={!explaining}>
        <p>根音是给和弦命名的基准音。一个和弦只有一个根音名，同名的音可以出现在不同弦上。</p>
        <p>
          <b>{nameStyle(name)}</b> 的根音是 <b>{rootName}</b>，
          {type ? type + ' 表示' + label : '没有后缀，表示大三和弦'}。
        </p>
        <p>
          蓝圈标出根音的位置。
          {rootNotes.map((n) => loc(n) + '（' + rootName + pitch(n).octave + '）').join('、')}
          {rootNotes.length > 1
            ? '都是 ' + rootName + '，高低不同。点蓝色弦号对比一下。'
            : ' 是这个按法里唯一的根音位置。'}
        </p>
        <p>
          <strong className="start-key">▲ 起拨</strong> 是这组练习的第一声。先用拇指拨 {loc(startNote)}
          ，再跟着六线谱走。
          {name === 'Am' && '比如弹 53231343，开头的 5 拨低音 A，遇到 3 才拨较高的 A。'}
        </p>
        <p>弹歌时按谱上标的弦起拨，低音也可以变化。例如 C/E 的根音是 C，最低音是 E。</p>
      </div>
      <div className="book-strings" role="group" aria-label="点弦试听">
        {stringOrder.map((s) => {
          const index = notes.findIndex((n) => n.string === s),
            p = notes[index]
          const success = !!p && index < passed
          const root = rootNotes.some((n) => n.string === s)
          const start = startNote.string === s
          return (
            <button
              key={s}
              disabled={!p}
              data-root={root ? s : undefined}
              data-start={start ? s : undefined}
              aria-description={
                root ? (start ? '起拨根音 ' : '根音 ') + rootName + pitch(p).octave : undefined
              }
              title={
                p
                  ? loc(p) +
                    ' · ' +
                    stringName(name, p) +
                    pitch(p).octave +
                    (root ? ' · 根音' : '') +
                    (start ? ' · 起拨' : '')
                  : s + ' 弦不拨'
              }
              className={success ? 'verified' : ''}
              aria-pressed={active?.string === s}
              aria-label={p ? '试听 ' + loc(p) + '，' + stringName(name, p) : s + ' 弦不拨'}
              onClick={() => play('single', p)}
            >
              {start && <span className="start-badge">起拨</span>}
              <small>{s} 弦</small>
              <b>{p ? stringName(name, p) : '×'}</b>
              {success && <Check />}
            </button>
          )
        })}
      </div>
      <p className="book-instruction" role="status">
        {instruction()}
      </p>
      <div className="book-actions">
        <button
          className="mark"
          title="从粗弦往细弦下扫，切到「扫弦练习」可对比上扫"
          aria-pressed={preview?.kind === 'down'}
          onClick={() => play('down')}
        >
          {preview?.kind === 'down' ? <Square /> : <Volume2 />}
          {preview?.kind === 'down' ? '停止试听' : '和弦试听'}
        </button>
        <button className="mark" aria-pressed={preview?.kind === 'slow'} onClick={() => play('slow')}>
          {preview?.kind === 'slow' ? <Square /> : <Music2 />}
          {preview?.kind === 'slow' ? '停止逐弦' : '逐弦实响'}
        </button>
        {check && (
          <button
            className="mark"
            aria-pressed={mic.active}
            onClick={verify}
            title="用麦克风依次检查每根弦的音高"
          >
            {mic.active ? <Square /> : <Mic />}
            {mic.active ? '停止检查' : completed ? '再查一次' : '真琴检查'}
          </button>
        )}
      </div>
    </div>
  )
}
