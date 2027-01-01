import { Button, ToggleButton } from '@heroui/react'
import { useMemo, useState } from 'react'
import { Check, Mic, MicOff, Volume2, CheckCircle2 } from 'lucide-react'
import { Board, Tabs, type Display } from '../../components/Board'
import { loc, pitch, type Lesson, type Position } from '../../lib/music'
import { centsBetween, closestString, locations, nearestNote, tuning } from '../../lib/listening'
import { useInput } from '../../hooks/useInput'
import type { Player } from '../../hooks/player'

function MicButton({
  mic,
  toggle,
  caption,
}: {
  mic: ReturnType<typeof useInput>
  toggle: () => void
  caption: string
}) {
  return (
    <Button
      variant={mic.active ? 'outline' : 'primary'}
      className={mic.active ? 'mark listening-now' : 'primary'}
      onPress={toggle}
      aria-pressed={mic.active}
    >
      {mic.active ? <MicOff /> : <Mic />}
      {mic.status === 'asking' ? '取消授权请求' : mic.active ? '停止识别' : caption}
    </Button>
  )
}
export function WaitBar({
  lesson,
  player,
  compact = false,
}: {
  lesson: Lesson
  player: Player
  compact?: boolean
}) {
  const { mic, follow, cursor, completed } = player
  // 跟练时麦克风会不断更新。每份谱只扫描一次，提前记下各格之前有多少个起音。
  const attacks = useMemo(() => {
    const counts = [0]
    for (const step of lesson.steps) {
      if (step.rest || !step.notes.length || (!step.hold && step.notes.length !== 1)) return null
      counts.push(counts[counts.length - 1] + (step.hold ? 0 : 1))
    }
    return counts
  }, [lesson.steps])
  if (!attacks) return null
  const pos = lesson.steps[cursor]?.notes[0]
  if (!pos) return null
  const target = pitch(pos, lesson.capo),
    hz = mic.value.hz
  const dev = hz ? centsBetween(hz, target.frequency) : 0
  const same = Math.abs(dev) <= 40
  const passed = attacks[cursor] - attacks[player.startIndex]
  const total = attacks[player.stopIndex] - attacks[player.startIndex]
  const bar = player.measures.findIndex((m) => cursor < m.end) + 1
  if (compact)
    return (
      <div className="listen-mode">
        <div role="group" aria-label="练习方式">
          <button aria-pressed={!mic.active} onClick={player.demo}>
            听示范
          </button>
          <MicButton mic={mic} toggle={follow} caption="弹对再走" />
        </div>
        {mic.active && player.retry && bar > 0 && (
          <button
            className="text-action"
            onClick={() => player.chooseLoop({ first: bar, last: bar, every: 0, increment: 5, ceiling: 140 })}
          >
            单练第 {bar} 小节
          </button>
        )}
        {(completed || mic.active || mic.error) && (
          <small role="status">
            {mic.error ||
              (completed
                ? '这一遍弹完了'
                : mic.status === 'asking'
                  ? '请允许麦克风权限'
                  : '请弹 ' +
                    loc(pos) +
                    ' · ' +
                    target.full +
                    '　' +
                    passed +
                    ' / ' +
                    total +
                    (hz
                      ? '　听到 ' + nearestNote(hz).full + (same ? '' : dev < 0 ? '，偏低' : '，偏高')
                      : '　同音先消音再拨'))}
          </small>
        )}
      </div>
    )
  return (
    <div className={'wait-bar card' + (mic.active ? ' live' : '')}>
      <div>
        <strong>
          {completed ? (
            <>
              <CheckCircle2 /> 这一遍弹完了
            </>
          ) : mic.active ? (
            '请弹 ' + loc(pos) + ' · ' + target.full
          ) : (
            '真琴跟练'
          )}
        </strong>
        <span>
          {mic.error ||
            (mic.status === 'asking'
              ? '请在浏览器里允许使用麦克风。'
              : mic.active
                ? (hz
                    ? '听到 ' +
                      nearestNote(hz).full +
                      (same ? ' · 同音请先消音再拨' : dev < 0 ? ' · 再高一点' : ' · 再低一点')
                    : '拨一个音，弹对后自动前进。') +
                  '　' +
                  passed +
                  ' / ' +
                  total
                : completed
                  ? '所有目标音都已通过。可以再试一次。'
                  : '用麦克风听单音，弹对再走。同音先消音再拨。')}
        </span>
      </div>
      <MicButton mic={mic} toggle={follow} caption={completed ? '再练一遍' : '弹对再走'} />
    </div>
  )
}

type TunerProps = { sound: (p: Position[]) => void; touch: () => void }
const kinds = ['吉他调音', '真琴音符识别'] as const
export function Tuner({ sound, touch }: TunerProps) {
  const [kind, setKind] = useState<(typeof kinds)[number]>(kinds[0])
  const [lock, setLock] = useState(0)
  const [mode, setMode] = useState<Display>('音名')
  const [manual, setManual] = useState<Position>({ string: 6, fret: 0 })
  const [heard, setHeard] = useState(0)
  const [matching, setMatching] = useState(0)
  const mic = useInput((r) => {
    if (!r.hz) {
      setMatching(0)
      return
    }
    touch()
    setHeard(r.hz)
    if (Math.abs(centsBetween(r.hz, (lock ? tuning[6 - lock] : closestString(r.hz)).frequency)) <= 5)
      setMatching((n) => Math.min(4, n + 1))
    else setMatching(0)
  })
  const hz = mic.value.hz
  const listening = kind === kinds[1]
  const ref = lock ? tuning[6 - lock] : closestString(heard || tuning[0].frequency)
  const note = nearestNote(heard || pitch(manual).frequency)
  const target = listening ? note : ref
  const offset = hz ? Math.round(centsBetween(hz, target.frequency)) : 0
  const ok = !!hz && Math.abs(offset) <= 5 && (listening || matching >= 3)
  const current = heard ? locations(note.midi) : locations(pitch(manual).midi)
  function preview(pos: Position) {
    mic.stop()
    setHeard(0)
    setManual(pos)
    sound([pos])
    touch()
  }
  function toggle() {
    if (mic.active) {
      mic.stop()
      return
    }
    setHeard(0)
    setMatching(0)
    void mic.start()
  }
  const status = !mic.active
    ? '等待开启'
    : mic.status === 'asking'
      ? '等待授权'
      : !hz
        ? '请单独拨响一根弦'
        : ok
          ? '音准到位'
          : Math.abs(offset) <= 5
            ? '保持一下'
            : offset < 0
              ? '偏低'
              : '偏高'
  return (
    <div className="workshop tuner">
      <Tabs
        items={kinds}
        value={kind}
        label="听音方式"
        set={(k) => {
          setKind(k)
          setHeard(0)
          setMatching(0)
        }}
      />
      <div className="tune-layout">
        <section className={'card dial' + (ok ? ' centered' : '')}>
          <div className="tune-caption">
            {listening ? '识别到的最近音名' : (lock ? '锁定' : '自动选弦') + ' · 第 ' + ref.string + ' 弦'}
          </div>
          <strong className="note-name">{listening && !heard ? '–' : target.full}</strong>
          <small>
            {hz ? hz.toFixed(1) + ' Hz' : '— Hz'}　/　
            {listening && !heard ? '等待输入' : '目标 ' + target.frequency.toFixed(1) + ' Hz'}
          </small>
          <div className="scale-dial">
            {Array.from({ length: 41 }, (_, i) => (
              <i key={i} className={i === 20 ? 'zero' : i % 4 ? '' : 'tick'} />
            ))}
            <b style={{ left: 50 + Math.max(-50, Math.min(50, offset)) + '%', opacity: hz ? 1 : 0.22 }} />
          </div>
          <div className="dial-labels">
            <span>−50</span>
            <span>0 音分</span>
            <span>+50</span>
          </div>
          <h2>
            {ok && <Check />}
            {status}
            {!!hz && ' · ' + (offset > 0 ? '+' : '') + offset + ' 音分'}
          </h2>
          <p>
            {!listening && hz && Math.abs(offset) > 5
              ? Math.abs(offset) > 100
                ? '相差较远，先核对弦号、目标音和八度。'
                : offset < 0
                  ? '轻轻拧紧一点，再拨弦确认。'
                  : '轻轻放松一点，再拨弦确认。'
              : listening
                ? '只识别单个音高。和弦与多弦齐响会影响结果。'
                : '指针靠近中央，连续稳定在 ±5 音分内就可以了。'}
          </p>
          <div className="mic-line">
            <MicButton mic={mic} toggle={toggle} caption="开启麦克风" />
            {mic.active && (
              <span className="signal" aria-label="输入电平">
                {Array.from({ length: 8 }, (_, i) => (
                  <i key={i} className={mic.value.level * 100 > i ? 'lit' : ''} />
                ))}
              </span>
            )}
          </div>
          {mic.error && <p role="alert">{mic.error}</p>}
        </section>
        <section className="card tune-strings">
          {listening ? (
            <>
              <h2>这个音在哪里？</h2>
              <p>
                {heard
                  ? '最近一次听到 ' + note.full + '，以下是前五品内可能的位置。'
                  : '开启麦克风弹一个音，或者先点击下方指板试听。'}
              </p>
              <div className="possible">
                {current.map((pos) => (
                  <button key={loc(pos)} className="mark" onClick={() => preview(pos)}>
                    <Volume2 />
                    {loc(pos)} · {pitch(pos).full}
                  </button>
                ))}
                {!current.length && <p>这个音在当前指板范围外。</p>}
              </div>
              <p>不同的弦可能弹出同一音高。单靠听音无法确定手指在哪根弦上。</p>
            </>
          ) : (
            <>
              <div className="card-heading">
                <h2>六弦标准音</h2>
                <ToggleButton
                  size="sm"
                  variant="ghost"
                  className="pill"
                  isSelected={!lock}
                  aria-pressed={!lock}
                  onChange={() => {
                    setLock(0)
                    setMatching(0)
                  }}
                >
                  自动选弦
                </ToggleButton>
              </div>
              <p>标准调弦 · A4 = 440 Hz。点弦号锁定，点喇叭试听。</p>
              <div className="tuning-keys">
                {tuning.map((t) => (
                  <div
                    key={t.string}
                    className={'tune-row' + (ref.string === t.string && (lock || heard) ? ' chosen' : '')}
                  >
                    <button
                      aria-pressed={t.string === lock}
                      onClick={() => {
                        setLock(t.string)
                        setMatching(0)
                      }}
                    >
                      <span>{t.string} 弦</span>
                      <i style={{ height: Math.max(1, t.string * 0.75) }} />
                      <b>{t.full}</b>
                      <small>{t.frequency.toFixed(1)} Hz</small>
                    </button>
                    <button
                      className="tool"
                      aria-label={'试听 ' + t.string + ' 弦'}
                      onClick={() => {
                        setLock(t.string)
                        preview({ string: t.string, fret: 0 })
                      }}
                    >
                      <Volume2 />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          <p className="local-note">仅在本机分析声音，不录音、不上传。试听或关闭调音窗口会关闭麦克风。</p>
        </section>
      </div>
      {listening && !!current.length && (
        <Board
          mode={mode}
          setMode={setMode}
          notes={[current.find((p) => p.string === manual.string) ?? current[0]]}
          marks={current}
          onPluck={preview}
        />
      )}
    </div>
  )
}
