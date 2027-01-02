import { useState, type ReactNode } from 'react'
import {
  ChevronLeft,
  Ellipsis,
  Hand,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Sheet } from './Sheet'
import { AppSlider } from '../ui/AppSlider'
import { Accompaniment, BeatPanel, Mixer } from '../Accompaniment'
import { useMix, useScoreClick } from '../MixContext'
import { ScoreModes } from '../RhythmicTab'
import { LoopPanel } from '../LoopPanel'
import type { Player } from '../../hooks/player'
import type { Lesson } from '../../lib/music'
import { tabDensities, tabDensityLabels, tabStyleFor } from '../../lib/notation'
import { usePhoneBack } from '../../hooks/usePhone'

export type PhoneRoom = {
  info: ReactNode
  shortcut?: ReactNode
  pager?: ReactNode
  pageSizes?: ReactNode
  showFull?: () => void
  segment?: () => void
  listening?: ReactNode
}
export type Zoom = 1 | 1.2 | 1.4
type HeadingProps = {
  lesson: Lesson
  room?: PhoneRoom
  expanded: boolean
  focus: (stand?: boolean) => void
  zoom: Zoom
  setZoom: (z: Zoom) => void
  lyrics: boolean
  toggleLyrics: () => void
  help: () => void
  stepBy: (n: number) => void
}

export function PhoneHeading({
  lesson,
  room,
  expanded,
  focus,
  zoom,
  setZoom,
  lyrics,
  toggleLyrics,
  help,
  stepBy,
}: HeadingProps) {
  const [more, show] = useState(false)
  const parent = usePhoneBack()
  const { prefs, setPrefs } = useMix()
  const hasLyrics = !!lesson.vocalLyrics?.length || lesson.steps.some((s) => s.lyric)
  const simple = tabStyleFor(lesson, prefs.tabStyle) === '入门' && !lesson.barBeats
  return (
    <>
      <div className="phone-title">
        {expanded ? (
          <button onClick={() => focus()} aria-label="退出放大">
            <Minimize2 />
            退出
          </button>
        ) : room && parent ? (
          <button onClick={parent.back} aria-label={'返回' + parent.label}>
            <ChevronLeft />
            {parent.label}
          </button>
        ) : (
          <button onClick={() => focus()} aria-label="放大线谱">
            <Maximize2 />
            专注
          </button>
        )}
        <h1>
          <button onClick={() => show(true)}>{room || expanded ? lesson.title : '六线谱'}</button>
        </h1>
        <div>
          {!expanded && room?.shortcut}
          <button aria-label="更多练习设置" aria-haspopup="dialog" onClick={() => show(true)}>
            <Ellipsis />
          </button>
        </div>
      </div>
      {room?.pager}
      {more && (
        <Sheet title="练习设置" close={() => show(false)} className="phone-options">
          <div
            onClick={(e) => {
              if ((e.target as Element).closest('.listen-mode button,.phone-link')) show(false)
            }}
          >
            {room?.info}
          </div>
          <section className="phone-option-set">
            <div>
              <b>六线谱</b>
              <ScoreModes lesson={lesson} prefs={prefs} setPrefs={setPrefs} />
            </div>
            {room?.pageSizes}
            <div>
              <b>谱面大小</b>
              <div className="phone-choice" role="group" aria-label="谱面大小">
                {tabDensities.map((value) => (
                  <button
                    key={value}
                    aria-pressed={prefs.tabDensity === value}
                    onClick={() => setPrefs({ ...prefs, tabDensity: value })}
                  >
                    {tabDensityLabels[value]}
                  </button>
                ))}
              </div>
            </div>
            {expanded && (
              <div>
                <b>放大倍数</b>
                <div className="phone-choice" role="group" aria-label="放大倍数">
                  {([1, 1.2, 1.4] as const).map((n) => (
                    <button key={n} aria-pressed={zoom === n} onClick={() => setZoom(n)}>
                      {Math.round(n * 100)}%
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={simple || prefs.tabCounts}
                  disabled={simple}
                  onChange={() => setPrefs({ ...prefs, tabCounts: !prefs.tabCounts })}
                />
                显示拍数
              </label>
              {hasLyrics && (
                <label>
                  <input type="checkbox" checked={lyrics} onChange={toggleLyrics} />
                  显示歌词
                </label>
              )}
            </div>
            <div className="phone-choice">
              <button onClick={() => stepBy(-1)}>
                <SkipBack />
                上一个音
              </button>
              <button onClick={() => stepBy(1)}>
                下一个音
                <SkipForward />
              </button>
            </div>
            <div className="phone-actions">
              <button
                onClick={() => {
                  show(false)
                  help()
                }}
              >
                怎么看谱
              </button>
              <button
                aria-label={expanded ? '退出专注' : '放大线谱'}
                onClick={() => {
                  show(false)
                  focus()
                }}
              >
                {expanded ? '退出专注' : '专注看谱'}
              </button>
            </div>
            {!expanded && (
              <button
                className="phone-stand"
                onClick={() => {
                  show(false)
                  focus(true)
                }}
              >
                <b>谱架模式</b>放大到 140%，播放时收起控制栏
              </button>
            )}
            <p>
              点音符试听，长按小节再点终点选循环。双指缩放谱面，双击空白处切换专注。横屏播放时轻点空白处找回控制栏。
            </p>
          </section>
        </Sheet>
      )}
    </>
  )
}

type PlayerProps = {
  player: Player
  tempo: number
  speed: (n: number) => void
  original: number
  first: number
  last: number
  progress: number
  current: number
  board?: boolean
  toggleBoard: () => void
  stepBy: (n: number) => void
}
export function PhonePlayer({
  player,
  tempo,
  speed,
  original,
  first,
  last,
  current,
  progress,
  board,
  toggleBoard,
  stepBy,
}: PlayerProps) {
  const { prefs, setPrefs, mix } = useMix()
  const click = useScoreClick()
  const [panel, open] = useState<'速度' | '循环练习' | '声音' | null>(null)
  const [sound, select] = useState('打拍')
  const { loop, running, count } = player
  const close = () => open(null)
  // 连续看谱时“当前分段”仍按用户设定的分段长度取值，不和全曲循环重复。
  const all = first === 1 && last === player.measures.length
  const start = all ? Math.floor((current - 1) / prefs.tabPageSize) * prefs.tabPageSize + 1 : first
  const end = all ? Math.min(last, start + prefs.tabPageSize - 1) : last
  return (
    <>
      <div className="phone-progress" aria-hidden>
        <i style={{ width: progress * 100 + '%' }} />
      </div>
      <button aria-label="调节速度" onClick={() => open('速度')}>
        <b>{player.effectiveTempo}</b>速度
      </button>
      <button aria-label="循环播放" aria-pressed={!!loop || prefs.loop} onClick={() => open('循环练习')}>
        <Repeat />
        {loop
          ? loop.first === loop.last
            ? '第 ' + loop.first + ' 节'
            : loop.first + '–' + loop.last
          : '循环'}
      </button>
      <button className="play" aria-label={running ? '暂停' : '播放'} onClick={player.toggle}>
        {count ? <strong>{count}</strong> : running ? <Pause /> : <Play />}
      </button>
      {board !== undefined ? (
        <button aria-label="显示指法" aria-pressed={board} onClick={toggleBoard}>
          <Hand />
          指法
        </button>
      ) : (
        <button aria-label="下一个音" onClick={() => stepBy(1)}>
          <StepForward />
          逐音
        </button>
      )}
      <button aria-label="声音" data-on={click.enabled || mix.enabled} onClick={() => open('声音')}>
        {prefs.volume ? <Volume2 /> : <VolumeX />}声音
      </button>
      {panel && (
        <Sheet title={panel} close={close}>
          {panel === '速度' ? (
            <div className="phone-speed">
              <div>
                <button aria-label="减慢 5 BPM" disabled={tempo <= 30} onClick={() => speed(tempo - 5)}>
                  <Minus />
                </button>
                <strong>
                  {tempo} <small>BPM</small>
                </strong>
                <button aria-label="加快 5 BPM" disabled={tempo >= 140} onClick={() => speed(tempo + 5)}>
                  <Plus />
                </button>
              </div>
              <AppSlider label="速度" min={30} max={140} value={tempo} onChange={speed} />
              <div className="phone-choice">
                {[0.5, 0.75, 1].map((r) => (
                  <button key={r} onClick={() => speed(Math.round(original * r))}>
                    {r === 1 ? '原速 ' + original : r * 100 + '%'}
                  </button>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={prefs.lead}
                  onChange={() => setPrefs({ ...prefs, lead: !prefs.lead })}
                />
                播放前数 4 拍
              </label>
            </div>
          ) : panel === '循环练习' ? (
            <LoopPanel
              legacy={prefs.loop}
              player={player}
              first={start}
              last={end}
              current={current}
              tempo={tempo}
              apply={(v) => {
                player.chooseLoop(v)
                if (prefs.loop) setPrefs({ ...prefs, loop: false })
                close()
              }}
            />
          ) : (
            <>
              <div className="phone-choice" role="group" aria-label="声音类型">
                {['打拍', '伴奏', '混音'].map((name) => (
                  <button key={name} aria-pressed={name === sound} onClick={() => select(name)}>
                    {name}
                  </button>
                ))}
              </div>
              {sound === '打拍' ? (
                <BeatPanel running={running} listening={player.mic.active} />
              ) : sound === '伴奏' ? (
                <Accompaniment />
              ) : (
                <Mixer />
              )}
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
