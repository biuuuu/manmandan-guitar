import { Button, ToggleButton } from '@heroui/react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AppSelect } from '../../components/ui/AppSelect'
import { AppSlider } from '../../components/ui/AppSlider'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Music4,
  Repeat,
  Pause,
  Play,
  RotateCcw,
  Target,
  CircleCheck,
} from 'lucide-react'
import { Board, type Display } from '../../components/Board'
import { Score } from '../../components/Score'
import { WaitBar } from '../tuner/Tuner'
import { usePlayer, type Player, type Prefs } from '../../hooks/player'
import {
  arrange,
  drills,
  chordNames,
  songs,
  layers,
  transitionHint,
  type StrumPattern,
} from '../../lib/repertoire'
import { Diagram } from '../../components/ChordDiagram'
import { catalog } from '../../lib/chords'
import { shapes, type Lesson, type ShapeName, type Position } from '../../lib/music'
import { tabPageSizes, type TabPageSize } from '../../lib/notation'

export const chordModes = ['逐弦检查', '分解和弦', '扫弦练习', '和弦转换'] as const
export const initialStudy = {
  song: 0,
  layer: 0,
  done: [] as string[],
  drill: 0,
  favorites: [] as ShapeName[],
  chord: 'Am' as ShapeName,
  second: 'C' as ShapeName,
  beats: 4,
  strumPattern: '上下交替' as StrumPattern,
  strumClick: true,
  chordMode: chordModes[0] as (typeof chordModes)[number],
}
type Study = typeof initialStudy
export type StudyProps = {
  study: Study
  change: (patch: Partial<Study>) => void
  blocked: boolean
  prefs: Prefs
  setPrefs: (p: Prefs) => void
  mode: Display
  setMode: (m: Display) => void
  tempos: Record<string, number>
  saveTempo: (key: string, n: number) => void
  help: () => void
  report: (text: string) => void
  touch: () => void
  onActive: (active: boolean) => void
}
const tips = [
  '每个数字拨一次，横线让上一音继续响。',
  '每小节第一拍同时拨两根弦，拇指轻一点。',
  '在有空隙的后半拍轻拨 3 弦，突出主旋律。',
]
const fullTips = [
  '从原谱提取最高音主旋律，节奏与完整版一致。',
  '保留主旋律与最低音骨架，适合先抓和声与换把位。',
  '原谱完整指弹：⇪ 为琶音，*↑ 为 AM 技巧/扫弦，sl. 滑音，H 击弦，𝄐 延长音。',
]
export function useActivity(player: Player, props: StudyProps) {
  const active = player.running || player.mic.status === 'live'
  useEffect(() => {
    props.onActive(active)
    return () => props.onActive(false)
  }, [active, props.onActive])
  useEffect(() => {
    if (props.blocked) player.pause()
  }, [props.blocked])
}
export function Stamp({ id, study, change }: Pick<StudyProps, 'study' | 'change'> & { id: string }) {
  const { done } = study
  const marked = done.includes(id)
  return (
    <button
      className={'mark' + (marked ? ' learned' : '')}
      aria-pressed={marked}
      onClick={() => change({ done: marked ? done.filter((n) => n !== id) : [...done, id] })}
    >
      {marked ? <CircleCheck /> : <Check />}
      {marked ? '已掌握' : '标记掌握'}
    </button>
  )
}

// 每幅小图的构图对应一首练习曲，按曲目 id 绑定，避免增删曲目后封面错位。
const coverPalettes: Record<string, [string, string, string]> = {
  star: ['#234e53', '#35686c', '#51868a'],
  joy: ['#fce8ba', '#edb565', '#d98645'],
  brother: ['#cde7d2', '#70ad89', '#347f68'],
  huguangsheng: ['#2b3441', '#485666', '#6d7b89'],
  'huguangsheng-simple': ['#3d4d4a', '#5d736a', '#8aa092'],
  breakup: ['#39364f', '#645473', '#9e7c8a'],
}
function Cover({ id }: { id: string }) {
  const colors = coverPalettes[id] ?? coverPalettes.star
  return (
    <svg className="cover" viewBox="0 0 80 80" aria-hidden="true">
      <rect width="80" height="80" fill={colors[0]} />
      <circle
        cx={id === 'joy' ? 46 : id === 'huguangsheng' ? 54 : id === 'breakup' ? 36 : 25}
        cy={id === 'huguangsheng' ? 26 : id === 'breakup' ? 24 : 29}
        r={id === 'joy' ? 18 : id === 'huguangsheng' ? 9 : id === 'breakup' ? 12 : 11}
        fill={id === 'huguangsheng' ? '#f6d79c' : id === 'breakup' ? '#f8d2ba' : '#fff3cb'}
      />
      {id === 'star' && (
        <>
          <circle cx="30" cy="24" r="10.5" fill={colors[0]} />
          <path
            d="M54 11l2 7 7 2-7 2-2 7-2-7-7-2 7-2ZM16 8l1 3 4 1-4 1-1 4-1-4-3-1 3-1ZM42 33l1 4 4 1-4 1-1 4-1-4-4-1 4-1"
            fill="#ffe49e"
          />
        </>
      )}
      <path d="M0 50Q18 39 40 47T80 38V80H0Z" fill={colors[1]} />
      <path d="M0 57Q24 70 44 53T80 54V80H0Z" fill={colors[2]} />
      {id === 'joy' && (
        <path d="M8 27q6-2 9 4 3-8 10-7m29-9q4-1 6 2 2-5 7-5" fill="none" stroke="#7d5939" strokeWidth="2" />
      )}
      {id === 'brother' && (
        <g fill="#395f4d">
          <path d="M34 53V32l10-15 10 15v20Z" />
          <path d="M44 17V9m-5 3h10" stroke="#395f4d" strokeWidth="2" />
          <path d="M40 43v-7a4 4 0 0 1 8 0v7Z" fill="#ffdf94" />
        </g>
      )}
      {id === 'huguangsheng' && (
        <g fill="#f7c873">
          <circle cx="17" cy="61" r="1.8" />
          <circle cx="25" cy="64" r="1.4" />
          <circle cx="34" cy="59" r="1.6" />
          <circle cx="48" cy="63" r="1.5" />
          <circle cx="62" cy="58" r="1.9" />
          <path d="M10 47h60" stroke="#ffffff33" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {id === 'huguangsheng-simple' && (
        <g fill="#f6e1ae" opacity="0.9">
          <circle cx="24" cy="60" r="1.6" />
          <circle cx="40" cy="57" r="1.8" />
          <circle cx="56" cy="62" r="1.5" />
          <path
            d="M12 44Q40 38 68 44"
            fill="none"
            stroke="#f6e1ae66"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      )}
      {id === 'breakup' && (
        <g fill="#ffe4cc" opacity="0.85">
          <circle cx="18" cy="18" r="1.5" />
          <circle cx="60" cy="15" r="1.2" />
          <circle cx="65" cy="31" r="1.6" />
          <path d="M0 64q20-6 40 0t40 0" fill="none" stroke="#f8d2ba88" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  )
}
export function Library(props: StudyProps) {
  const { study, change } = props
  const song = songs[study.song] ?? songs[0]
  const lesson = useMemo(() => arrange(song, study.layer), [song, study.layer])
  return (
    <main className="study-layout">
      <aside className="card song-list">
        <h2>
          <Music4 />
          新手练习曲库
        </h2>
        {songs.map((s, i) => (
          <button
            key={s.id}
            className="song-option"
            aria-pressed={study.song === i}
            onClick={() => change({ song: i, layer: study.song === i ? study.layer : (s.defaultLayer ?? 0) })}
          >
            <Cover id={s.id} />
            <span>
              <b>{s.name}</b>
              <small>{s.detail}</small>
              <span
                className="mini-progress"
                aria-label={
                  '掌握 ' +
                  (s.layerLabels ?? layers).filter((_, l) => study.done.includes(s.id + '-' + l)).length +
                  ' 层'
                }
              >
                {(s.layerLabels ?? layers).map((level, l) => (
                  <i key={level} className={study.done.includes(s.id + '-' + l) ? 'filled' : ''} />
                ))}
              </span>
            </span>
          </button>
        ))}
        <p>每层独立记录。先拿下最喜欢的一句，再往下练。</p>
      </aside>
      <Deck key={song.id} {...props} lesson={lesson} songMode />
    </main>
  )
}

function sliceLesson(lesson: Lesson, start: number, count: number, perBar: number): Lesson {
  const startBar = start / perBar
  const endBar = (start + count) / perBar
  return {
    ...lesson,
    steps: lesson.steps.slice(start, start + count),
    ...(lesson.vocalLyrics
      ? {
          vocalLyrics: lesson.vocalLyrics
            .filter((v) => v.bar >= startBar && v.bar < endBar)
            .map((v) => ({ ...v, bar: v.bar - startBar })),
        }
      : {}),
  }
}

// 曲库、基本功和和弦共用一个跟练组件。和弦详情使用这里的播放器，试听和跟谱可互相停止。
export function Deck(
  props: StudyProps & { lesson: Lesson; songMode?: boolean; chordHeader?: (player: Player) => ReactNode },
) {
  const {
    lesson,
    songMode,
    chordHeader,
    study,
    change,
    mode,
    setMode,
    prefs,
    setPrefs,
    touch,
    report,
    help,
  } = props
  const isChord = !!chordHeader
  const song = songs[study.song] ?? songs[0]
  const [repeatAt, repeat] = useState<number | null>(null)
  const perBar = lesson.division * (lesson.beatsPerBar ?? 4)
  const pageSize = perBar * (songMode ? prefs.tabPageSize : 2)
  const isolated = repeatAt !== null
  const actual = useMemo(
    () => (repeatAt === null ? lesson : sliceLesson(lesson, repeatAt, pageSize, perBar)),
    [lesson, repeatAt, pageSize, perBar],
  )
  const speedKey = songMode ? song.id : lesson.id
  const tempo = props.tempos[speedKey] ?? lesson.tempo
  const options = isolated ? { ...prefs, loop: true } : prefs
  const player = usePlayer(actual, tempo, options, report)
  useActivity(player, props)
  const { cursor, peek, seek, pause, jump } = player
  const absoluteCursor = cursor + (repeatAt ?? 0)
  const phrase = Math.floor(absoluteCursor / pageSize)
  const total = Math.ceil(lesson.steps.length / pageSize)
  const pageStart = phrase * pageSize
  const pageEnd = Math.min(pageStart + pageSize, lesson.steps.length)
  const startBar = pageStart / perBar + 1
  const endBar = Math.ceil(pageEnd / perBar)
  const barCount = endBar - startBar + 1
  const offset = isolated ? 0 : pageStart
  const visible = sliceLesson(actual, offset, pageSize, perBar)
  const maxFret = Math.max(5, ...visible.steps.flatMap((s) => s.notes.map((p) => p.fret)))
  const step = actual.steps[cursor]
  const shape = step.chord
  // 试听只借用逐弦谱的高亮，不移动跟练进度。分解和弦的顺序不同，试听时暂时取消选中。
  const preview = player.preview
  const scoreCursor =
    preview && isChord
      ? study.chordMode === '分解和弦'
        ? -1
        : visible.steps.findIndex((s) => !s.hold && s.notes[0].string === preview.pos.string)
      : cursor - offset
  // 整曲播放时谱面跟随游标翻页。局部循环用当前页的切片，游标改用切片内的位置。
  function focus(on: boolean) {
    pause()
    jump(on ? absoluteCursor - pageStart : absoluteCursor)
    repeat(on ? pageStart : null)
  }
  function resizePage(tabPageSize: TabPageSize) {
    if (tabPageSize === prefs.tabPageSize) return
    if (isolated) {
      // 先用整曲位置确定新循环区间，再换算成片内游标，缩小范围也不会跳回开头。
      const nextPageSize = tabPageSize * perBar
      const nextStart = Math.floor(absoluteCursor / nextPageSize) * nextPageSize
      pause()
      jump(absoluteCursor - nextStart)
      repeat(nextStart)
    }
    setPrefs({ ...prefs, tabPageSize })
  }
  function go(n: number) {
    pause()
    if (isolated) {
      repeat(n * pageSize)
      jump(0)
    } else jump(n * pageSize)
  }
  function selectLayer(n: number) {
    if (n === study.layer) return
    pause()
    jump(cursor)
    change({ layer: n })
  }
  function move(i: number, listen = true) {
    touch()
    seek(i + offset, listen)
  }
  // 方向键和逐音按钮跨过延音格，点谱仍可从任意半拍开始。
  function advance(delta: number) {
    let i = cursor
    do {
      i = (i + delta + actual.steps.length) % actual.steps.length
    } while (actual.steps[i].hold && i !== cursor)
    move(i - offset)
  }
  function hand(pos: Position) {
    touch()
    player.explore(pos)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        props.blocked ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      ) {
        e.preventDefault()
        if (!e.repeat) player.toggle()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        advance(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div className="deck">
      {chordHeader ? (
        chordHeader(player)
      ) : (
        <div className="deck-title">
          <div>
            <h1>{lesson.title}</h1>
            <p>{songMode ? song.focus : lesson.intro}</p>
          </div>
          <Stamp {...props} id={lesson.id} />
        </div>
      )}
      {songMode && (
        <div className="layer-strip">
          <div role="group" aria-label="指弹分层">
            {(song.layerLabels ?? layers).map((label, n) => (
              <button key={label} aria-pressed={study.layer === n} onClick={() => selectLayer(n)}>
                <b>{study.done.includes(song.id + '-' + n) ? <Check /> : n + 1}</b>
                {label}
              </button>
            ))}
          </div>
          <span>{(song.layerTips ?? (song.fullTab ? fullTips : tips))[study.layer]}</span>
        </div>
      )}
      <Board
        mode={mode}
        setMode={setMode}
        notes={player.preview ? [player.preview.pos] : peek ? [peek] : step.notes}
        marks={shape ? shapes[shape].filter((p) => p.fret) : visible.steps.flatMap((s) => s.notes)}
        chord={shape}
        startNote={step.startNote}
        onPluck={hand}
        resetPeek={peek ? () => seek(cursor, false) : undefined}
        hold={!player.preview && !peek && step.hold}
        kept={peek ? undefined : step.kept}
        maxFret={maxFret}
        capo={lesson.capo}
      />
      <Score
        transportAbove={songMode && barCount > 2}
        extra={
          songMode && (
            <div className="phrase-controls">
              <div className="score-modes">
                <div className="tabs" role="group" aria-label="每页显示小节数">
                  {tabPageSizes.map((size) => (
                    <ToggleButton
                      key={size}
                      size="sm"
                      variant="ghost"
                      isSelected={size === prefs.tabPageSize}
                      aria-pressed={size === prefs.tabPageSize}
                      onChange={() => resizePage(size)}
                    >
                      {size} 小节
                    </ToggleButton>
                  ))}
                </div>
              </div>
              <div className="phrase-navigation">
                <button
                  className="tool"
                  aria-label="上一句"
                  disabled={phrase === 0}
                  onClick={() => go(phrase - 1)}
                >
                  <ChevronLeft />
                </button>
                <b>
                  第 {startBar === endBar ? startBar : startBar + '–' + endBar} 小节{' '}
                  <small>/ {song.bars.length}</small>
                </b>
                <button
                  className="tool"
                  aria-label="下一句"
                  disabled={phrase === total - 1}
                  onClick={() => go(phrase + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <ToggleButton
                size="sm"
                variant="ghost"
                className="pill"
                isSelected={isolated}
                aria-pressed={isolated}
                onChange={() => focus(!isolated)}
              >
                <Repeat />
                {isolated ? '取消单句循环' : barCount === 2 ? '循环这两小节' : '循环这 ' + barCount + ' 小节'}
              </ToggleButton>
            </div>
          )
        }
        lesson={visible}
        advance={advance}
        player={{ ...player, cursor: scoreCursor, seek: move }}
        tempo={tempo}
        setTempo={(n) => props.saveTempo(speedKey, n)}
        prefs={options}
        setPrefs={(next) => {
          if (isolated && !next.loop) focus(false)
          // 单句循环临时打开循环，切谱或调音量时不要把它写成全局偏好。
          setPrefs(isolated && next.loop ? { ...next, loop: prefs.loop } : next)
        }}
        help={help}
      />
      {(!isChord || study.chordMode === '分解和弦') && <WaitBar lesson={actual} player={player} />}
      <div className="study-note">
        {songMode ? song.source + '　·　' + (song.subtitle ?? 'C 大调入门改编') : lesson.target}　
        {songMode || isChord
          ? prefs.tabStyle === '入门'
            ? '「–」延音，不用再拨。'
            : '点「怎么看谱」对照时值图例。'
          : '打开循环，慢速练稳再加速。'}
        {!songMode && '　已循环 ' + player.laps + ' 次'}
      </div>
    </div>
  )
}

export function Fundamentals(props: StudyProps) {
  const { study, change } = props
  const lesson = drills[study.drill]
  return (
    <div className="workshop training">
      <div className="page-intro">
        <Target />
        <div>
          <h1>基本功练习</h1>
          <p>今天只挑一个小动作，慢慢弹顺。</p>
        </div>
      </div>
      <div className="drill-list">
        {drills.map((d, n) => (
          <button key={d.id} aria-pressed={study.drill === n} onClick={() => change({ drill: n })}>
            <b>{study.done.includes(d.id) ? <Check /> : '0' + (n + 1)}</b>
            {d.title}
          </button>
        ))}
      </div>
      <Deck {...props} lesson={lesson} key={lesson.id} />
    </div>
  )
}

export function Transitions(props: StudyProps & { selectFirst: (name: ShapeName) => void }) {
  const { study, change, mode, setMode, prefs, tempos, saveTempo, report } = props
  // 与单和弦练习共用起始手形，回到逐弦检查时也能继续核对它。
  const { chord: a, second: b, beats } = study
  const bpm = tempos.switch ?? 48
  const lesson = useMemo<Lesson>(
    () => ({
      id: 'switch',
      title: '和弦转换',
      guide: [],
      target: '',
      intro: '',
      tip: '',
      division: 1,
      tempo: 48,
      steps: [a, b].flatMap((chord) =>
        // 每次换和弦只在第一拍下扫，其余拍让琴弦继续振动。
        Array.from({ length: beats }, (_, i) => ({
          notes: shapes[chord],
          chord,
          stroke: 'down' as const,
          hold: i > 0,
        })),
      ),
    }),
    [a, b, beats],
  )
  const player = usePlayer(lesson, bpm, { ...prefs, click: true, loop: true }, report)
  useActivity(player, props)
  const { cursor, running, count, peek } = player
  const current = cursor < beats ? a : b,
    next = current === a ? b : a
  const ticks = cursor % beats
  function swap() {
    player.seek(current === a ? beats : 0)
  }
  return (
    <div className="transitions">
      <section className="card change-box">
        <div className="choose-pair">
          {(['chord', 'second'] as const).map((key, n) => (
            <label key={key}>
              {n ? '换到' : '从'}
              <AppSelect
                label={n ? '第二个和弦' : '第一个和弦'}
                value={study[key]}
                compact
                onChange={(val) => {
                  const selected = val as ShapeName
                  if (key === 'chord') props.selectFirst(selected)
                  else change({ second: selected })
                }}
                options={chordNames.map((c) => ({ value: c, label: c, disabled: c === (n ? a : b) }))}
              />
            </label>
          ))}
          <label>
            每{' '}
            <AppSelect
              label="换和弦拍数"
              value={String(beats)}
              compact
              onChange={(val) => change({ beats: +val })}
              options={[2, 4, 8].map((n) => ({ value: String(n), label: String(n) }))}
            />{' '}
            拍换一次
          </label>
        </div>
        <div className="change-pair">
          {[a, b].map((name, n) => (
            <button
              key={name}
              className={current === name ? 'current' : ''}
              aria-label={'练习 ' + name}
              onClick={() => player.seek(n * beats)}
            >
              <Diagram name={name} />
              <span>
                <small>{name === current ? '现在按' : '准备换'}</small>
                <b>{name}</b>
                <small>
                  <span className="change-root">根音 {catalog[name].rootName}</span> ·{' '}
                  {shapes[name][0].string} 弦起
                </small>
              </span>
            </button>
          ))}
          <ArrowRight className={current === b ? 'backwards' : ''} />
        </div>
        <div className="change-count">
          {Array.from({ length: beats }, (_, i) => (
            <b className={ticks === i ? 'on' : ''} key={i}>
              {i + 1}
            </b>
          ))}
        </div>
        <p className="change-hint">
          <b>
            {current} → {next}
          </b>
          {transitionHint(current, next)}
        </p>
        <div className="change-tools">
          <div className="flex min-w-[140px] flex-1 items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap tabular-nums">
            <span>{bpm} BPM</span>
            <AppSlider
              label="转换速度"
              min={30}
              max={120}
              value={bpm}
              onChange={(val) => saveTempo('switch', val)}
            />
          </div>
          <Button variant="primary" className="primary" onPress={player.toggle}>
            {running ? <Pause /> : <Play />}
            {count ? '准备 ' + count : running ? '暂停转换' : '开始转换'}
          </Button>
          <button className="mark" onClick={swap}>
            手动换一次
          </button>
          <button className="tool" aria-label="重置转换" onClick={() => player.seek(0, false)}>
            <RotateCcw />
          </button>
        </div>
        <small>第一拍轻轻下扫一次，最后一拍准备换手形。节拍会一直循环。已跟练 {player.laps} 轮。</small>
      </section>
      <Board
        notes={peek ? [peek] : shapes[current]}
        marks={shapes[current]}
        chord={current}
        mode={mode}
        setMode={setMode}
        onPluck={player.explore}
        resetPeek={peek ? () => player.seek(cursor, false) : undefined}
      />
    </div>
  )
}
