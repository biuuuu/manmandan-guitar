import { Button } from '@heroui/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ArrowRight,
  CircleCheck,
  Ear,
  Lightbulb,
  Mic,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
} from 'lucide-react'
import { NumberNote, Tabs, Fretboard } from '../../components/Board'
import { audio } from '../../lib/audio'
import { pitch, loc, type Position } from '../../lib/music'
import { nearestNote } from '../../lib/listening'
import { useInput } from '../../hooks/useInput'
import { degrees, lengths, notesInRange, prompts, questions, singingOffset } from '../../lib/solfege'
import type { SingingProps } from './SolfegePage'

type Result = { first: boolean; task: number[] }
export function SingingQuiz(props: SingingProps) {
  const { singing, update } = props
  const { mode, prompt, length } = singing
  const [round, setRound] = useState(() => questions(singing))
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<Result[]>([])
  const [review, setReview] = useState(false)
  const mistakes = results.filter((r) => !r.first)
  const score = results.length - mistakes.length
  const streak = results.length - 1 - results.map((r) => r.first).lastIndexOf(false)
  const finished = index >= round.length
  function restart(redo: boolean) {
    setRound(redo ? mistakes.map((r) => r.task) : questions(singing))
    setIndex(0)
    setResults([])
    setReview(redo)
  }
  function finish(first: boolean) {
    if (index !== results.length) return
    setResults([...results, { first, task: round[index] }])
    update({
      answered: singing.answered + 1,
      correct: singing.correct + Number(first),
      best: Math.max(singing.best, first ? streak + 1 : 0),
    })
  }
  return (
    <section className="sol-quiz card">
      <div className="sol-row">
        <h2>
          {review ? '错题重练' : '本轮练习'}
          <small>
            {Math.min(index + 1, round.length)} / {round.length}
          </small>
        </h2>
        {mode === '看音认唱名' ? (
          <Tabs label="认读题型" items={prompts} value={prompt} set={(v) => update({ prompt: v })} />
        ) : mode === '听音记忆' ? (
          <Tabs label="记忆长度" items={lengths} value={length} set={(v) => update({ length: v })} />
        ) : (
          <span className="sol-streak">本轮连对 {streak}</span>
        )}
      </div>
      <div className="sol-progress" aria-label={'本轮首答正确 ' + score + ' 题'}>
        {round.map((_, i) => (
          <i
            key={i}
            className={results[i] ? (results[i].first ? 'right' : 'retry') : i === index ? 'now' : ''}
          />
        ))}
      </div>
      {finished ? (
        <div className="sol-report">
          <Trophy />
          <h2>{mistakes.length ? '这一轮练完了' : '全都答对了！'}</h2>
          <p>
            首答正确 {score} / {round.length} 题
          </p>
          {mistakes.length > 0 && (
            <div className="sol-errors">
              {mistakes.map(({ task }, i) => (
                <span key={i}>{task.map((n) => degrees[n].syllable).join(' · ')}</span>
              ))}
            </div>
          )}
          <div className="sol-actions">
            {mistakes.length > 0 && (
              <button className="mark" onClick={() => restart(true)}>
                <RotateCcw />
                重练错题
              </button>
            )}
            <Button variant="primary" className="primary" onPress={() => restart(false)}>
              再来一轮
              <ArrowRight />
            </Button>
          </div>
        </div>
      ) : (
        <Question
          key={index}
          {...props}
          task={round[index]}
          finish={finish}
          last={index === round.length - 1}
          next={() => setIndex(index + 1)}
        />
      )}
    </section>
  )
}

type QuestionProps = SingingProps & {
  task: number[]
  finish: (first: boolean) => void
  last: boolean
  next: () => void
}
function Question({
  singing,
  task,
  finish,
  next,
  last,
  blocked,
  report,
  touch,
  onActive,
  prefs,
}: QuestionProps) {
  const { mode, prompt, range } = singing
  const scale = notesInRange(range, mode)
  const target = degrees[task[0]]
  const finding = mode === '指板找音'
  const memory = mode === '听音记忆'
  const singingMode = mode === '跟唱校音'
  const ear = memory || mode === '听音辨唱名'
  const visual = mode === '看音认唱名' && prompt === '看指板'
  const [attempt, setAttempt] = useState<number[]>([])
  const [position, setPosition] = useState<Position>()
  const [solved, setSolved] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [helped, setHelped] = useState(false)
  const [listened, setListened] = useState(false)
  const [playing, setPlaying] = useState(false)
  const playback = useRef({ seq: 0, timer: 0 })
  const stable = useRef(0)
  const mic = useInput(({ hz }) => {
    if (!singingMode || solved) return
    // 持续约三百毫秒唱稳才通过，避免扫过目标音的滑音被算作命中。
    if (!hz || Math.abs(singingOffset(hz, target.frequency)) > 40) stable.current = 0
    else if (++stable.current === 6) complete(true)
  })
  const hz = mic.value.hz
  const offset = hz ? singingOffset(hz, target.frequency) : 0
  const hint = task.map((n) => degrees[n].syllable).join(' → ')
  function stopSound() {
    playback.current.seq++
    clearTimeout(playback.current.timer)
    audio.stop()
  }
  function stop() {
    stopSound()
    setPlaying(false)
    mic.stop()
  }
  const onStop = useEffectEvent(() => stop())
  const onStopSound = useEffectEvent(() => stopSound())
  useEffect(() => {
    const hide = () => {
      if (document.hidden) onStop()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      onStopSound()
    }
  }, [])
  useEffect(() => {
    if (!blocked) return
    const timer = window.setTimeout(onStop, 0)
    return () => window.clearTimeout(timer)
  }, [blocked])
  useEffect(() => {
    onActive(mic.status === 'live' || playing)
    return () => onActive(false)
  }, [mic.status, playing, onActive])
  // 试听与收音互斥。题目按音频时钟等距播放，切题或离开页面后取消尚未响起的音。
  async function play(notes: Position[], question = false) {
    stop()
    touch()
    const id = playback.current.seq
    try {
      await audio.enable()
      if (id !== playback.current.seq || document.hidden) return
      audio.pluck(notes, audio.now + 0.04, undefined, 0.67)
      if (question) {
        setPlaying(true)
        playback.current.timer = window.setTimeout(
          () => {
            if (id !== playback.current.seq) return
            setPlaying(false)
            setListened(true)
          },
          (notes.length - 1) * 670 + 430,
        )
      }
    } catch {
      report('声音无法播放，请检查浏览器音频权限。')
    }
  }
  function listen() {
    void play(
      task.map((n) => degrees[n].pos),
      true,
    )
  }
  function complete(ok: boolean, answer?: Position) {
    if (solved) return
    mic.stop()
    touch()
    setSolved(true)
    finish(ok && !helped)
    setFeedback(
      (ok ? (singingMode ? '唱准了！' : '答对了！') : '答案是 ') +
        hint +
        (memory ? '' : ' · ' + target.full + ' · ' + loc(answer ?? target.pos)),
    )
  }
  function pick(n: number) {
    if (solved || (ear && (!listened || playing))) return
    void play([degrees[n].pos])
    const answer = memory && attempt.length < task.length ? [...attempt, n] : [n]
    setAttempt(answer)
    setFeedback('')
    if (answer.length < task.length) return
    if (answer.every((v, i) => v === task[i])) complete(true)
    else {
      setHelped(true)
      const miss = answer.findIndex((v, i) => v !== task[i])
      setFeedback(
        memory
          ? '第 ' + (miss + 1) + ' 个音没对上。重听后从第一个音再试。'
          : '你选了 ' + degrees[n].syllable + '（' + degrees[n].name + '），再试一次。',
      )
    }
  }
  function pluck(p: Position) {
    void play([p])
    if (!finding || solved) return
    setPosition(p)
    const selected = pitch(p)
    if (selected.midi === target.midi) {
      complete(true, p)
    } else {
      setHelped(true)
      setFeedback(
        selected.syllable === target.syllable
          ? '唱名对了，试试' +
              (selected.midi > target.midi ? '低' : '高') +
              '一个八度的 ' +
              target.syllable +
              '。'
          : loc(p) + ' 是 ' + selected.syllable + '（' + selected.full + '），再找找。',
      )
    }
  }
  function show() {
    stop()
    setHelped(true)
    complete(false)
  }
  function toggleMic() {
    if (mic.active) {
      mic.stop()
      return
    }
    stopSound()
    setPlaying(false)
    stable.current = 0
    void mic.start()
  }
  const instruction = finding
    ? '在指板上点出这个音，同音高的其他位置也算对。'
    : visual
      ? '橙色问号处的音，应该怎么唱？'
      : memory
        ? '听完后，按原来的顺序点唱名。'
        : ear
          ? '听一个音，选出它的唱名。可以先听 Do 作参照。'
          : singingMode
            ? '先听示范，再用舒服的音高跟唱。可以高唱或低唱一个八度。'
            : prompt === '看音名'
              ? '这个音名对应哪个唱名？'
              : '这个简谱数字怎么唱？'
  const locked = ear && !solved && (!listened || playing)
  return (
    <>
      <div className={'sol-question' + (visual || finding ? ' with-frets' : '')}>
        <p>{instruction}</p>
        {ear ? (
          <>
            <div className="sol-slots">
              {task.map((d, i) => (
                <span
                  key={i}
                  className={
                    solved
                      ? 'done'
                      : attempt.length === task.length && attempt[i] !== d
                        ? 'miss'
                        : attempt[i] !== undefined
                          ? 'filled'
                          : ''
                  }
                >
                  {solved ? (
                    degrees[d].syllable
                  ) : attempt[i] !== undefined ? (
                    degrees[attempt[i]].syllable
                  ) : (
                    <Ear />
                  )}
                </span>
              ))}
            </div>
            <div className="sol-actions">
              <Button variant="primary" className="primary" onPress={listen}>
                <Volume2 />
                {playing ? '重新播放' : listened ? '再听一遍' : '播放题目'}
              </Button>
              <button className="mark" onClick={() => void play([degrees[0].pos])}>
                听参照 Do
              </button>
              {memory && (
                <button
                  className="tool"
                  title="清空本次作答"
                  aria-label="清空本次作答"
                  disabled={solved || !attempt.length}
                  onClick={() => {
                    setAttempt([])
                    setFeedback('')
                  }}
                >
                  <RotateCcw />
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="sol-prompt">
              <strong>
                {finding || singingMode ? (
                  target.syllable
                ) : visual ? (
                  loc(target.pos)
                ) : prompt === '看音名' ? (
                  target.name
                ) : (
                  <NumberNote note={target.pos} />
                )}
              </strong>
              {(finding || singingMode) && <span>{target.full}</span>}
              <button className="mark" onClick={listen}>
                <Volume2 />
                {singingMode ? '听示范' : '听目标音'}
              </button>
            </div>
          </>
        )}
        {prefs.volume === 0 && <p>当前静音，请在「练习设置」里调高音量。</p>}
      </div>
      {(finding || visual) && (
        <Fretboard
          mode={solved ? '唱名' : '隐藏'}
          notes={
            visual
              ? [target.pos]
              : solved
                ? [position && pitch(position).midi === target.midi ? position : target.pos]
                : position
                  ? [position]
                  : []
          }
          marks={visual && !solved ? [] : scale.map((d) => d.pos)}
          onPluck={pluck}
        />
      )}
      {singingMode ? (
        <div className="sol-voice">
          <div className="sol-gauge" aria-hidden="true">
            <span>偏低</span>
            <div>{!!hz && <i style={{ left: Math.max(0, Math.min(100, 50 + offset / 4)) + '%' }} />}</div>
            <span>偏高</span>
          </div>
          <strong>
            {solved
              ? '本题结束'
              : mic.status === 'asking'
                ? '请允许麦克风权限'
                : !mic.active
                  ? '听示范后，点「开始跟唱」'
                  : !hz
                    ? '正在听，请唱一个稳定的长音…'
                    : '听到 ' +
                      nearestNote(hz).syllable +
                      ' · ' +
                      (Math.abs(offset) <= 40 ? '保持住' : offset > 0 ? '再低一点' : '再高一点')}
          </strong>
          <Button variant="primary" className="primary" onPress={toggleMic} isDisabled={solved}>
            {mic.active ? <Square /> : <Mic />}
            {mic.active ? '停止收音' : '开始跟唱'}
          </Button>
          <p>{mic.error || '麦克风只在本机检测音高，不录音，也不判断发音。'}</p>
        </div>
      ) : (
        !finding && (
          <div className="sol-choices" role="group" aria-label="选择唱名">
            {scale.map((d) => (
              <button
                key={d.i}
                disabled={locked || solved}
                className={
                  solved && task.includes(d.i)
                    ? 'correct'
                    : !solved && !memory && attempt.includes(d.i)
                      ? 'wrong'
                      : ''
                }
                onClick={() => pick(d.i)}
              >
                {d.syllable}
              </button>
            ))}
          </div>
        )
      )}
      <div className="sol-answer">
        <p className={solved ? 'correct' : feedback ? 'retry' : ''} role="status">
          {solved && <CircleCheck />}
          {feedback ||
            (locked
              ? playing
                ? '仔细听，等声音播完再选。'
                : '点「播放题目」开始。'
              : finding
                ? '圆点标出音阶里常用的位置。'
                : singingMode
                  ? '唱稳约 0.3 秒就能过关。'
                  : '答错可以再试。答错或看过答案的题目会进入本轮错题。')}
        </p>
        {solved ? (
          <Button variant="primary" className="primary" onPress={next}>
            {last ? '本轮结果' : '下一题'}
            <ArrowRight />
          </Button>
        ) : (
          <button className="text-action" onClick={show}>
            <Lightbulb />
            看答案
          </button>
        )}
      </div>
    </>
  )
}
