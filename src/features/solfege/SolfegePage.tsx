import { Button } from '@heroui/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AppSlider } from '../../components/ui/AppSlider'
import {
  AudioLines,
  ArrowRight,
  ArrowDown,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Music4,
  SkipBack,
  SkipForward,
  Ear,
  Guitar,
  Headphones,
  Mic,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trophy,
} from 'lucide-react'
import { Board, Tabs, NumberNote, type Display } from '../../components/Board'
import { Tablature } from '../../components/Score'
import { RhythmicTab, ScoreModes } from '../../components/RhythmicTab'
import { tabStyleFor } from '../../lib/notation'
import { MetronomeIcon } from '../../components/Art'
import { WaitBar } from '../tuner/Tuner'
import { useActivity, type StudyProps } from '../workshop/Workshop'
import { usePlayer } from '../../hooks/player'
import { loc, pitch, equal, type Position } from '../../lib/music'
import { directions, modes, ranges, notesInRange, scaleLesson, type Singing } from '../../lib/solfege'
import { SingingQuiz } from './SingingQuiz'

export type SingingProps = StudyProps & { singing: Singing; update: (patch: Partial<Singing>) => void }
const menu = [
  { icon: AudioLines, text: '听一遍，跟着弹和唱' },
  { icon: BookOpen, text: '认音名、简谱和品位' },
  { icon: Guitar, text: '看唱名，在琴弦上找' },
  { icon: Ear, text: '听一个音，选出唱名' },
  { icon: Headphones, text: '听完一组音，再点出来' },
  { icon: Mic, text: '听示范，自己唱一遍' },
]

export function Solfege(props: SingingProps) {
  const { singing, update } = props
  const { mode, range, direction, length, prompt, correct, answered, best } = singing
  return (
    <div className="sol-page">
      <div className="sol-title">
        <div>
          <h1>唱名练习</h1>
          <p>
            {mode === '音阶跟练'
              ? 'C 大调 · C 唱 Do，简谱记作 1。先听，再唱，最后在琴弦上找。'
              : 'C 大调 · 每轮 8 题。先从三个音开始，练完可以重做错题。'}
          </p>
        </div>
        <Tabs label="练习音域" items={ranges} value={range} set={(v) => update({ range: v })} />
      </div>
      <div className="sol-layout">
        <div className="sol-side card">
          <div className="sol-menu" role="group" aria-label="唱名练习模式">
            {modes.map((name, i) => {
              const { icon: Icon, text } = menu[i]
              return (
                <button
                  key={name}
                  aria-label={name}
                  aria-pressed={name === mode}
                  onClick={() => update({ mode: name })}
                >
                  <Icon />
                  <span>
                    <b>{name}</b>
                    <small>{text}</small>
                  </span>
                  <ChevronRight />
                </button>
              )
            })}
          </div>
          {mode !== '音阶跟练' && (
            <div className="sol-record" title="首次答对的题数及历史最高连对数。使用提示或重试后不计入首答。">
              <Trophy />
              <span>
                首答正确{' '}
                <b>
                  {correct} / {answered}
                </b>
              </span>
              <span>
                最高连对 <b>{best}</b>
              </span>
            </div>
          )}
        </div>
        <div className="sol-stage">
          {mode !== '音阶跟练' && <div className="task-reminder">{menu[modes.indexOf(mode)].text}</div>}
          {/* 切换练习时丢弃原来的题目与音频排程，计时器和麦克风由对应组件回收。 */}
          {mode === '音阶跟练' ? (
            <Scale key={range + direction} {...props} />
          ) : (
            <SingingQuiz key={mode + range + prompt + length} {...props} />
          )}
        </div>
      </div>
    </div>
  )
}

function Scale(props: SingingProps) {
  const { singing, update, prefs, report, tempos, saveTempo, touch } = props
  const { range, direction, loop } = singing
  const tabRef = useRef<HTMLElement>(null)
  const [mode, setMode] = useState<Display>('唱名')
  const scale = notesInRange(range, '音阶跟练')
  const lesson = useMemo(() => scaleLesson(range, direction), [range, direction])
  const style = tabStyleFor(lesson, prefs.tabStyle)
  // 切换方向会重建跟练播放器，唱名开关单独按谱面保存，换音域或重开也能继续对照。
  const nameKey = style === '入门' ? 'beginnerNames' : 'advancedNames'
  const showNames = singing[nameKey]
  const bpm = tempos.solfege ?? lesson.tempo
  const player = usePlayer(lesson, bpm, { ...prefs, loop }, report)
  useActivity(player, props)
  const { cursor, running, count, peek, completed, mic } = player
  const current = peek ?? lesson.steps[cursor].notes[0]
  const order = lesson.steps.map((s) => s.notes[0])
  // 往返中一个唱名会出现两次。点谱时直接用时间顺序的下标，避免跳回上行的同一音。
  function seekNote(i: number) {
    touch()
    player.seek(i)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (props.blocked || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        seekNote(cursor + (e.key === 'ArrowLeft' ? -1 : 1))
      } else if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      ) {
        e.preventDefault()
        if (!e.repeat) player.toggle()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function choose(p: Position) {
    touch()
    // 往返时优先选当前位置之后的同音，保留当前行进方向。
    let i = order.findIndex((n, i) => i >= cursor && equal(n, p))
    if (i < 0) i = order.findIndex((n) => equal(n, p))
    if (i < 0) player.explore(p)
    else player.seek(i)
  }
  return (
    <>
      <section className="card sol-scale">
        <div className="sol-row">
          <h2>
            音阶跟练{' '}
            <small>
              {cursor + 1} / {order.length}
            </small>
          </h2>
          <button
            className="text-action sol-jump"
            onClick={() => tabRef.current?.scrollIntoView({ block: 'end' })}
          >
            看六线谱
            <ArrowDown />
          </button>
          <Tabs label="音阶走向" items={directions} value={direction} set={(v) => update({ direction: v })} />
        </div>
        <div
          className="sol-ladder"
          role="group"
          aria-label="唱名与音高对照"
          style={{ '--columns': scale.length } as CSSProperties}
        >
          {scale.map((d) => {
            // 圆点高度按半音差排列，Mi 到 Fa、Si 到 Do 的台阶更小。
            const rise = (d.midi - scale[0].midi) / 12
            return (
              <button
                key={d.i}
                style={{ '--rise': rise } as CSSProperties}
                aria-pressed={equal(d.pos, current)}
                aria-label={'试听 ' + d.syllable + '，' + d.full + '，' + loc(d.pos)}
                onClick={() => choose(d.pos)}
              >
                <span className="sol-stem">
                  <b>{d.syllable}</b>
                </span>
                <span className="sol-caption">
                  {d.full}
                  <i /> <NumberNote note={d.pos} />
                </span>
                <small>
                  {d.pos.string}弦{d.pos.fret ? d.pos.fret + '品' : '空弦'}
                </small>
              </button>
            )
          })}
        </div>
        <div className="sol-controls">
          <Button variant="primary" className="primary" onPress={player.toggle}>
            {running ? <Pause /> : <Play />}
            {count ? '准备 ' + count : running ? '暂停音阶' : '播放音阶'}
          </Button>
          <button
            className="tool"
            aria-label="回到第一个音"
            title="回到第一个音"
            onClick={() => player.seek(0, false)}
          >
            <RotateCcw />
          </button>
          <button
            className="tool"
            aria-label="循环音阶"
            title="循环音阶"
            aria-pressed={loop}
            onClick={() => update({ loop: !loop })}
          >
            <Repeat />
          </button>
          <p className="sol-tip">
            {player.muted
              ? '请在「练习设置」里调高音量。'
              : prefs.muteNotes
                ? '「跟谱自弹」已开启。关闭后可以听到音阶示范。'
                : mic.active || completed
                  ? '每次只弹一个音，弹准了再看下一个。'
                  : peek
                    ? loc(peek) +
                      ' 是 ' +
                      pitch(peek).full +
                      '，唱作 ' +
                      pitch(peek).syllable +
                      '。点击上方唱名回到音阶。'
                    : direction === '跳进'
                      ? '先从 Do 跳到 Mi，再从下一个音开始跳。看橙色圆点，试着提前唱出来。'
                      : range === '完整音阶'
                        ? '点圆圈听音。两个 Do 相差一个八度，简谱下方的点表示低八度。'
                        : '点圆圈听音，再跟着橙色圆点唱。简谱下方的点表示低八度。'}
          </p>
          <div className="flex min-w-[140px] items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap tabular-nums">
            <span>{bpm} BPM</span>
            <AppSlider
              label="音阶速度"
              min={30}
              max={120}
              value={bpm}
              onChange={(val) => saveTempo('solfege', val)}
            />
          </div>
        </div>
      </section>
      <section ref={tabRef} className="card score-card sol-tab" aria-label="音阶六线谱" data-notation={style}>
        <div className="sol-tab-head">
          <div className="score-title">
            <h2>
              <Music4 />
              六线谱<span className="meter">一拍一音</span>
            </h2>
            <ScoreModes lesson={lesson} prefs={prefs} setPrefs={props.setPrefs} />
          </div>
          <button
            className="tool"
            aria-label="上一个音"
            title="上一个音（←）"
            onClick={() => seekNote(cursor - 1)}
          >
            <SkipBack />
          </button>
          <button
            className="tool"
            aria-label="下一个音"
            title="下一个音（→）"
            onClick={() => seekNote(cursor + 1)}
          >
            <SkipForward />
          </button>
          <button
            className="tool"
            aria-pressed={prefs.click}
            aria-label="随谱打拍"
            title="随谱打拍"
            onClick={() => props.setPrefs({ ...prefs, click: !prefs.click })}
          >
            <MetronomeIcon />
          </button>
          <button
            className="sol-caption-toggle"
            aria-pressed={showNames}
            title="在谱下显示或隐藏唱名"
            onClick={() => update({ [nameKey]: !showNames })}
          >
            {showNames ? '隐藏唱名' : '显示唱名'}
          </button>
          <button className="help" aria-label="怎么看谱" onClick={props.help}>
            <CircleHelp />
            <span>怎么看谱</span>
          </button>
        </div>
        {style === '入门' ? (
          <Tablature lesson={lesson} cursor={cursor} peek={peek} seek={seekNote} syllables={showNames} />
        ) : (
          <RhythmicTab
            lesson={lesson}
            cursor={cursor}
            peek={peek}
            seek={seekNote}
            syllables={showNames}
            prefs={prefs}
            setPrefs={props.setPrefs}
          />
        )}
      </section>
      <Board
        notes={[current]}
        marks={scale.map((d) => d.pos)}
        mode={mode}
        setMode={setMode}
        onPluck={choose}
      />
      <WaitBar player={player} lesson={lesson} />
      <button className="text-action sol-next" onClick={() => update({ mode: '看音认唱名' })}>
        记住了，试试认唱名 <ArrowRight />
      </button>
    </>
  )
}
