import { useState } from 'react'
import { Open3D, Viewer3D } from '../guitar3d/Toggle3D'
import { Button } from '@heroui/react'
import { ArrowDown, ArrowUp, AudioLines, Pause, Play, RotateCcw, Volume2 } from 'lucide-react'
import { MetronomeIcon } from '../../components/Art'
import { Tabs } from '../../components/Board'
import { Diagram } from '../../components/ChordDiagram'
import { AppSlider } from '../../components/ui/AppSlider'
import { nameStyle } from '../../lib/chords'
import { cn } from '../../lib/cn'
import { type Lesson, type Step } from '../../lib/music'
import { strumPatterns, type StrumPattern } from '../../lib/repertoire'
import { usePlayer } from '../../hooks/player'
import { useActivity, type StudyProps } from '../workshop/workshopModel'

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
    <svg
      className="h-[95px] w-[74%] @max-[545px]:h-[69px] @max-[420px]:h-[54px] @max-[420px]:w-[91%]"
      viewBox="0 0 154 98"
      aria-hidden="true"
    >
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
  const [show3D, setShow3D] = useState(false)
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
    <div className="strumming @container">
      <section className="card p-[clamp(12px,2.8cqw,23px)]" aria-label="上下扫弦对比">
        <h2 className="gap-3.5 text-[15px] font-medium @max-[545px]:text-[13px]">
          <strong className="text-ink text-[28px] font-semibold tracking-[-0.025em] @max-[420px]:text-[23px]">
            {nameStyle(chord)}
          </strong>{' '}
          左手按住和弦，右手可以分开拨、一起拨，也可以扫弦。
        </h2>
        <div className="mt-3 grid grid-cols-[0.82fr_1fr_1fr] gap-[clamp(6px,2cqw,16px)] @max-[420px]:grid-cols-[0.84fr_1fr_1fr]">
          <div className="strum-shape flex flex-col items-center justify-center gap-[7px] rounded-[14px] py-[13px] text-[13px] text-gray @max-[420px]:gap-1 @max-[420px]:px-0.5 @max-[420px]:py-[9px]">
            <Diagram name={chord} active={preview?.pos.string} />
            <span className="@max-[545px]:text-[12px] @max-[420px]:max-w-[55px] @max-[420px]:text-center @max-[420px]:text-[11px] @max-[420px]:whitespace-normal">
              左起 6 弦　× 不扫
            </span>
          </div>
          {/* 即使本节奏型的第二格是空挥，也能单独试听一次上扫。 */}
          {lesson.steps.slice(0, 2).map((step) => {
            const down = step.stroke === 'down'
            const label = down ? '下扫试听' : '上扫试听'
            return (
              <button
                key={step.stroke}
                className={cn(
                  'flex flex-col items-center justify-center gap-[7px] rounded-[14px] py-[13px] text-[14px] hover:shadow-[inset_0_0_0_1.5px_currentColor] data-[playing]:bg-[#fff0e3] data-[playing]:text-[#a74217] data-[playing]:shadow-[inset_0_0_0_2px_var(--color-orange)] @max-[420px]:gap-1 @max-[420px]:px-0.5 @max-[420px]:py-[9px]',
                  down ? 'bg-tint text-strum-down' : 'bg-[#edf1f6] text-strum-up',
                )}
                aria-label={label}
                aria-pressed={preview?.kind === step.stroke}
                data-playing={(running || preview) && stroke === step.stroke ? true : undefined}
                onClick={() => {
                  touch()
                  void player.previewChord(step.notes, step.stroke!)
                }}
              >
                <b className="inline-flex items-center gap-1.5 text-[16px] font-[650] @max-[420px]:gap-[3px] @max-[420px]:text-[13px] @max-[420px]:[&_svg]:w-[14px]">
                  <Volume2 />
                  {label}
                </b>
                <StrokePicture
                  step={step}
                  active={preview?.kind === step.stroke ? preview?.pos.string : undefined}
                />
                <span className="@max-[545px]:text-[12px] @max-[420px]:text-center @max-[420px]:text-[11px] @max-[420px]:whitespace-normal">
                  {down ? '朝地面' : '往上回'} · {step.notes[0].string} → {step.notes.at(-1)!.string} 弦
                </span>
              </button>
            )
          })}
        </div>
        <p className="mt-3.5 text-[14px] leading-[1.6] text-gray @max-[545px]:text-[13px] @max-[420px]:mt-[9px]">
          下扫从粗弦扫向细弦。上扫从细弦往回扫，刚开始轻轻带过 1、2、3 弦就好。
        </p>
      </section>
      <div className="my-2.5">
        {show3D ? (
          <Viewer3D player={player} close={() => setShow3D(false)} />
        ) : (
          <Open3D open={() => setShow3D(true)} />
        )}
      </div>
      <section className="card mt-3.5 p-[clamp(12px,2.8cqw,23px)]" aria-label="跟拍扫弦">
        <div className="strum-heading flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="@max-[420px]:text-[16px]">
            <AudioLines />
            跟拍扫弦 <small className="bg-light rounded-[7px] px-2 py-[3px] text-[13px] text-gray">4/4</small>
          </h2>
          <Tabs
            label="扫弦节奏型"
            items={patterns}
            value={strumPattern}
            set={(v) => change({ strumPattern: v })}
          />
        </div>
        <p className="mt-3.5 text-[14px] leading-[1.6] text-gray @max-[545px]:text-[13px] @max-[420px]:mt-[9px]">
          {guidance}
        </p>
        <div
          className="strum-grid my-[14px] mb-[19px] grid grid-cols-8 gap-[clamp(3px,1.1cqw,10px)] @max-[420px]:my-[9px] @max-[420px]:mb-[13px]"
          role="group"
          aria-label="点半拍体验扫弦或空挥"
        >
          {lesson.steps.map((step, i) => {
            const down = step.stroke === 'down'
            const dir = down ? '下扫' : '上扫'
            const active = !preview && !count && cursor === i
            return (
              <button
                key={i}
                className={cn(
                  'flex-col gap-1.5 rounded-[12px] py-2.5 text-[13px] hover:shadow-[inset_0_0_0_1.5px_currentColor] @max-[545px]:rounded-[8px] @max-[545px]:text-[12px] @max-[420px]:gap-[3px] @max-[420px]:py-[7px] @max-[420px]:text-[11px]',
                  step.hold
                    ? 'air-stroke border border-dashed border-line bg-panel text-gray aria-pressed:bg-panel aria-pressed:text-gray aria-pressed:shadow-[inset_0_0_0_2px_var(--color-orange)]'
                    : cn(
                        'aria-pressed:bg-[#fff0e3] aria-pressed:text-[#a74217] aria-pressed:shadow-[inset_0_0_0_2px_var(--color-orange)]',
                        down ? 'bg-tint text-strum-down' : 'bg-[#edf1f6] text-strum-up',
                      ),
                )}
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
                <b
                  className={cn(
                    i % 2 === 1
                      ? 'text-[14px] leading-[23px] @max-[420px]:text-[12px] @max-[420px]:leading-[19.5px]'
                      : 'text-[18px] @max-[420px]:text-[15px]',
                  )}
                >
                  {counts[i]}
                </b>
                {down ? (
                  <ArrowDown className="h-[37px] w-[31px] stroke-[2.4] @max-[420px]:h-[27px] @max-[420px]:w-[24px]" />
                ) : (
                  <ArrowUp className="h-[37px] w-[31px] stroke-[2.4] @max-[420px]:h-[27px] @max-[420px]:w-[24px]" />
                )}
                <span>{step.hold ? '空挥' : dir}</span>
              </button>
            )
          })}
        </div>
        <div className="strum-controls flex flex-wrap items-center gap-2.5 @max-[420px]:gap-1.5">
          <Button
            variant="primary"
            className="primary @max-[420px]:h-[37px] @max-[420px]:gap-1 @max-[420px]:px-[9px] @max-[420px]:text-[13px]"
            onPress={player.toggle}
          >
            {running ? <Pause /> : <Play />}
            {count ? '准备 ' + count : running ? '暂停扫弦' : '开始扫弦'}
          </Button>
          <button
            className="tool"
            aria-label="回到第一拍"
            title="回到第一拍"
            onClick={() => player.seek(0, false)}
          >
            <RotateCcw />
          </button>
          <div className="text-ink mx-2.5 flex flex-1 items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap tabular-nums @max-[545px]:order-4 @max-[545px]:mx-0 @max-[545px]:mt-1.5 @max-[545px]:basis-full">
            <span>{bpm} BPM</span>
            <AppSlider
              label="扫弦速度"
              min={30}
              max={120}
              value={bpm}
              onChange={(val) => saveTempo('strumming', val)}
            />
          </div>
          <button
            className="mark aria-pressed:bg-tint aria-pressed:border-copper-rim aria-[pressed=false]:border-line aria-[pressed=false]:text-gray @max-[545px]:ml-auto @max-[420px]:h-[37px] @max-[420px]:gap-1 @max-[420px]:px-[9px] @max-[420px]:text-[13px]"
            aria-pressed={strumClick}
            onClick={() => change({ strumClick: !strumClick })}
          >
            <MetronomeIcon />
            节拍声
          </button>
        </div>
        <p className="strum-tip mt-3.5 text-[13px] leading-[1.6] text-gray @max-[420px]:mt-[9px]">
          已循环 {player.laps} 次 · 点任一格可以单练。{lesson.tip}
        </p>
      </section>
    </div>
  )
}
