import { ArrowDown, ArrowUp, AudioLines, Pause, Play, RotateCcw, Volume2 } from 'lucide-react'
import { MetronomeIcon } from '../../components/Art'
import { Tabs } from '../../components/Board'
import { Diagram } from '../../components/ChordDiagram'
import { nameStyle } from '../../lib/chords'
import { type Lesson, type Step } from '../../lib/music'
import { strumPatterns, type StrumPattern } from '../../lib/repertoire'
import { usePlayer } from '../../hooks/player'
import { useActivity, type StudyProps } from '../workshop/Workshop'
const patterns = Object.keys(strumPatterns) as StrumPattern[]
const counts = ['1', '和', '2', '和', '3', '和', '4', '和']

// 正面看琴身，6 弦靠天花板，1 弦靠地面。箭头仅覆盖本次实际要碰的弦。
function StrokePicture({ step, active }: { step: Step; active?: number }) {
  const down = step.stroke === 'down'
  const y = (s: number) => 11 + (6 - s) * 15
  const first = y(step.notes[0].string)
  const last = y(step.notes.at(-1)!.string)
  const arrow =
    'M86 ' +
    (first + (down ? -5 : 5)) +
    'V' +
    last +
    'm-10 ' +
    (down ? -9 : 9) +
    'L86 ' +
    last +
    'l10 ' +
    (down ? -9 : 9)
  return (
    <svg className="stroke-picture" viewBox="0 0 154 98" aria-hidden="true">
      {[6, 5, 4, 3, 2, 1].map((s) => {
        const hit = step.notes.some((n) => n.string === s)
        return (
          <g key={s} transform={'translate(0 ' + y(s) + ')'} opacity={hit ? 1 : 0.32}>
            <text x="3" y="4" fontSize="12" fill="currentColor">
              {s}
            </text>
            <path
              d="M22 0H150"
              stroke={s === active ? '#ed773c' : 'currentColor'}
              strokeWidth={s === active ? 4 : 0.8 + s * 0.36}
              strokeLinecap="round"
            />
          </g>
        )
      })}
      <path
        d={arrow}
        fill="none"
        stroke="white"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={arrow}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Strumming(props: StudyProps & { lesson: Lesson }) {
  const { study, change, lesson, prefs, tempos, saveTempo, report, touch } = props
  const { chord, strumPattern, strumClick } = study
  const bpm = tempos.strumming ?? lesson.tempo
  const player = usePlayer(lesson, bpm, { ...prefs, loop: true, click: strumClick }, report)
  useActivity(player, props)
  const { preview, cursor, count, running } = player
  const current = lesson.steps[cursor]
  const stroke = preview?.kind ?? (count || current.hold ? undefined : current.stroke)
  const guidance = player.muted
    ? '当前静音，可在「练习设置」调高音量。'
    : prefs.muteNotes
      ? '已开启「跟谱自弹」，在练习设置里关闭它就能听到示范。'
      : lesson.intro
  return (
    <div className="strumming">
      <section className="card strum-examples" aria-label="上下扫弦对比">
        <h2>
          <strong>{nameStyle(chord)}</strong> 左手按住和弦，右手可以分开拨、一起拨，也可以扫弦。
        </h2>
        <div className="stroke-compare">
          <div className="strum-shape">
            <Diagram name={chord} active={preview?.pos.string} />
            <span>左起 6 弦　× 不扫</span>
          </div>
          {/* 即使本节奏型的第二格是空挥，也能单独试听一次上扫。 */}
          {lesson.steps.slice(0, 2).map((step) => {
            const down = step.stroke === 'down'
            const label = down ? '下扫试听' : '上扫试听'
            return (
              <button
                key={step.stroke}
                className={'stroke-demo ' + step.stroke}
                aria-label={label}
                aria-pressed={preview?.kind === step.stroke}
                data-playing={(running || preview) && stroke === step.stroke ? true : undefined}
                onClick={() => {
                  touch()
                  void player.previewChord(step.notes, step.stroke!)
                }}
              >
                <b>
                  <Volume2 />
                  {label}
                </b>
                <StrokePicture
                  step={step}
                  active={preview?.kind === step.stroke ? preview?.pos.string : undefined}
                />
                <span>
                  {down ? '朝地面' : '往上回'} · {step.notes[0].string} → {step.notes.at(-1)!.string} 弦
                </span>
              </button>
            )
          })}
        </div>
        <p>下扫从粗弦扫向细弦。上扫从细弦往回扫，刚开始轻轻带过 1、2、3 弦就好。</p>
      </section>
      <section className="card strum-rhythm" aria-label="跟拍扫弦">
        <div className="strum-heading">
          <h2>
            <AudioLines />
            跟拍扫弦 <small>4/4</small>
          </h2>
          <Tabs
            label="扫弦节奏型"
            items={patterns}
            value={strumPattern}
            set={(v) => change({ strumPattern: v })}
          />
        </div>
        <p>{guidance}</p>
        <div className="strum-grid" role="group" aria-label="点半拍体验扫弦或空挥">
          {lesson.steps.map((step, i) => {
            const down = step.stroke === 'down'
            const dir = down ? '下扫' : '上扫'
            const active = !preview && !count && cursor === i
            return (
              <button
                key={i}
                className={step.hold ? 'air-stroke' : step.stroke}
                aria-label={
                  '第 ' +
                  (Math.floor(i / 2) + 1) +
                  ' 拍' +
                  (down ? '前半拍' : '后半拍') +
                  '，' +
                  (step.hold ? (down ? '向下空挥' : '向上空挥') : dir)
                }
                aria-pressed={active}
                onClick={() => {
                  touch()
                  player.seek(i)
                }}
              >
                <b>{counts[i]}</b>
                {down ? <ArrowDown /> : <ArrowUp />}
                <span>{step.hold ? '空挥' : dir}</span>
              </button>
            )
          })}
        </div>
        <div className="strum-controls">
          <button className="primary" onClick={player.toggle}>
            {running ? <Pause /> : <Play />}
            {count ? '准备 ' + count : running ? '暂停扫弦' : '开始扫弦'}
          </button>
          <button
            className="tool"
            aria-label="回到第一拍"
            title="回到第一拍"
            onClick={() => player.seek(0, false)}
          >
            <RotateCcw />
          </button>
          <label>
            {bpm} BPM
            <input
              aria-label="扫弦速度"
              type="range"
              min="30"
              max="120"
              value={bpm}
              onChange={(e) => saveTempo('strumming', +e.target.value)}
            />
          </label>
          <button
            className="mark"
            aria-pressed={strumClick}
            onClick={() => change({ strumClick: !strumClick })}
          >
            <MetronomeIcon />
            节拍声
          </button>
        </div>
        <p className="strum-tip">
          已循环 {player.laps} 次 · 点任一格可以单练。{lesson.tip}
        </p>
      </section>
    </div>
  )
}
