import { Alert, Button, Chip, Kbd, ProgressBar, Toast, toast } from '@heroui/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'wouter'
import {
  ArrowRight,
  AudioLines,
  BookMarked,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Flame,
  Grid2X2,
  Guitar,
  LibraryBig,
  Lightbulb,
  List,
  ListMusic,
  Music2,
  PartyPopper,
  Radio,
  Settings2,
  Target,
} from 'lucide-react'
import { Brand, CourseArt, MetronomeIcon } from '../components/Art'
import { Board, type Display } from '../components/Board'
import { RhythmKey } from '../components/RhythmicTab'
import { Score } from '../components/Score'
import { ChordBook } from '../features/chords/ChordBook'
import { clipLesson, ClipStudio } from '../features/clips/Clip'
import { Explore } from '../features/explore/Explore'
import { Guide, Guidebook, Modal, Settings } from '../features/guide/Guide'
import { Metronome } from '../features/metronome/Metronome'
import { Solfege } from '../features/solfege/SolfegePage'
import { Tuner, WaitBar } from '../features/tuner/Tuner'
import { Fundamentals, initialStudy, Library } from '../features/workshop/Workshop'
import { usePlayer, type Prefs } from '../hooks/player'
import { equal, groups, lessons, shapes, type Position } from '../lib/music'
import { day, fmt } from './storage'
import { usePracticeStore } from './store'

const pages = [
  { id: 'practice', path: '/', title: '练习室', icon: Guitar },
  { id: 'library', path: '/library', title: '练习曲库', icon: LibraryBig },
  { id: 'training', path: '/training', title: '基本功练习', icon: Target },
  { id: 'chords', path: '/chords', title: '和弦库', icon: BookMarked },
  { id: 'tuner', path: '/tuner', title: '调音器', icon: Radio },
  { id: 'metronome', path: '/metronome', title: '节拍器', icon: MetronomeIcon },
  { id: 'solfege', path: '/solfege', title: 'Do Re Mi', icon: Music2 },
  { id: 'explore', path: '/explore', title: '指板探索', icon: Grid2X2 },
  { id: 'guide', path: '/guide', title: '乐理手册', icon: BookOpen },
  { id: 'clips', path: '/clips', title: '我的片段', icon: ListMusic },
] as const

type Page = (typeof pages)[number]['id']
type Dialog = 'settings' | 'help' | 'lesson' | 'achieved' | 'route' | null

const pathByPage = Object.fromEntries(pages.map((p) => [p.id, p.path])) as Record<Page, string>
const pageFromLocation = (location: string): Page => pages.find((p) => p.path === location)?.id ?? 'practice'

// 单独订阅今日计时，每秒更新只重渲染这一小块数字，不触发整棵页面重渲染。
function PracticeClock() {
  const clock = usePracticeStore((s) => s.saved.times[day()] ?? 0)
  return (
    <span className="time" title="播放和手动跟练的活跃时间">
      <Flame />
      今日练习{' '}
      <b>
        {fmt(Math.floor(clock / 60))}:{fmt(clock % 60)}
      </b>
    </span>
  )
}

const reportToast = (text: string) => {
  if (text) toast(text, { timeout: 2600 })
}

export function App() {
  const [location, navigate] = useLocation()
  const page = pageFromLocation(location)
  const index = usePracticeStore((s) => s.saved.index)
  const done = usePracticeStore((s) => s.saved.done)
  const prefs = usePracticeStore((s) => s.saved.prefs)
  const mode = usePracticeStore((s) => s.saved.mode)
  const tempos = usePracticeStore((s) => s.saved.tempos)
  const clips = usePracticeStore((s) => s.saved.clips)
  const clipIndex = usePracticeStore((s) => s.saved.clipIndex)
  const study = usePracticeStore((s) => s.saved.study)
  const singing = usePracticeStore((s) => s.saved.singing)
  const metronome = usePracticeStore((s) => s.saved.metronome)
  const blocked = usePracticeStore((s) => s.storageBlocked)
  const save = usePracticeStore((s) => s.patch)
  const updateSaved = usePracticeStore((s) => s.update)
  const tickClock = usePracticeStore((s) => s.tickClock)

  const [metroRunning, setMetroRunning] = useState(false)
  const [studying, setStudying] = useState(false)
  const [modal, show] = useState<Dialog>(null)
  const report = reportToast
  const lesson = page === 'clips' ? clipLesson(clips[clipIndex]) : lessons[index]
  const tempo = tempos[lesson.id] ?? lesson.tempo
  const doneHere = done.includes(lesson.id)
  const activeUntil = useRef(0)
  const tabFocus = useRef(false)
  const player = usePlayer(lesson, tempo, prefs, report)
  const { cursor, peek, running, seek, pause, toggle, explore, jump } = player
  const step = lesson.steps[cursor]
  const active = running || studying || player.mic.status === 'live' || metroRunning
  const open = (what: Dialog) => {
    setMetroRunning(false)
    pause()
    show(what)
  }
  const changePrefs = (next: Prefs) => save({ prefs: next })
  const touch = () => {
    activeUntil.current = Date.now() + 4500
  }

  // 浏览器前进/后退切换 hash 路由时，也要停止播放和节拍并关闭弹层。
  const prevPage = useRef(page)
  useEffect(() => {
    if (prevPage.current === page) return
    prevPage.current = page
    setMetroRunning(false)
    pause()
    jump(0)
    show(null)
    window.scrollTo(0, 0)
  }, [page, pause, jump])

  useEffect(() => {
    // 只累计实际播放或刚进行过拨弦操作的时间，切后台或阅读说明时暂停。
    const id = setInterval(() => {
      if (document.hidden || modal || (!active && Date.now() > activeUntil.current)) return
      tickClock()
    }, 1000)
    return () => clearInterval(id)
  }, [active, modal, tickClock])

  const select = (n: number) => {
    pause()
    jump(0)
    save({ index: n })
    navigate(pathByPage.practice)
    show(null)
    window.scrollTo(0, 0)
  }
  const goPage = (n: Page) => {
    if (page === n) return
    setMetroRunning(false)
    pause()
    jump(0)
    navigate(pathByPage[n])
    show(null)
    window.scrollTo(0, 0)
  }
  function mark() {
    if (doneHere) {
      save({ done: done.filter((v) => v !== lesson.id) })
      report('已取消本课的学会标记')
      return
    }
    save({ done: [...done, lesson.id] })
    open('achieved')
  }
  function tryPosition(pos: Position) {
    touch()
    if (step.notes.some((v) => equal(v, pos))) {
      seek(cursor)
      return
    }
    const idx = lesson.steps.findIndex((v, i) => i > cursor && v.notes.some((n) => equal(n, pos)))
    const any = idx < 0 ? lesson.steps.findIndex((v) => v.notes.some((n) => equal(n, pos))) : idx
    if (any >= 0 && !step.chord) seek(any)
    else explore(pos)
  }
  useEffect(() => {
    // 鼠标点过谱面后，空格应启动跟练。用 Tab 键聚焦按钮时保留原生空格操作。
    const onPointer = () => {
      tabFocus.current = false
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabFocus.current = true
      if (
        page !== 'practice' ||
        modal ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement
      )
        return
      if (e.code === 'Space') {
        if (tabFocus.current && e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if (!e.repeat) toggle()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        touch()
        seek(cursor + (e.key === 'ArrowRight' ? 1 : -1))
      } else if (e.key === 'Home') {
        e.preventDefault()
        seek(0, false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  })
  const route = (
    <div className="route">
      <div className="route-top">
        <CourseArt />
        <h2>学习路线</h2>
        <p>
          已学会 <b>{done.length}</b> / {lessons.length} 课
        </p>
        <ProgressBar
          aria-label="学习进度"
          value={done.length}
          maxValue={lessons.length}
          color="accent"
          size="sm"
          className="w-[46%]"
        >
          <ProgressBar.Track className="bg-white/90">
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
      </div>
      <div className="route-list">
        {groups.map((g) => (
          <div className="group" key={g.name}>
            <h3>{g.name}</h3>
            {lessons.slice(g.start, g.end).map((item, j) => {
              const n = j + g.start,
                completed = done.includes(item.id)
              return (
                <button
                  key={item.id}
                  className={'lesson' + (completed ? ' done' : '')}
                  aria-current={n === index ? 'step' : undefined}
                  onClick={() => select(n)}
                >
                  <span className="order">{completed ? <Check /> : fmt(n + 1)}</span>
                  {item.title}
                  {index === n && <AudioLines className="sound-wave" />}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )

  const dialogs: Record<NonNullable<Dialog>, [string, ReactNode]> = {
    settings: ['练习设置', <Settings prefs={prefs} setPrefs={changePrefs} />],
    lesson: [lesson.title, <Guide lesson={lesson} close={() => show(null)} />],
    help: [
      '怎么看六线谱？',
      <>
        <ol className="guide">
          <li>最上面是最细的 1 弦，往下依次是 2 到 6 弦。从左往右读，上下对齐的音一起拨。</li>
          <li>
            线上数字表示品位，0 是空弦。有固定手形的练习可选「和弦 × 谱」，左手按上方和弦，右手拨 ×
            标出的弦。和弦图上方的 × 则表示那根弦不弹。
          </li>
          {page === 'solfege' ? (
            <li>
              音阶跟练每拍弹一个音。入门谱线下方标着唱名，点「隐藏唱名」可改看拍数。进阶谱可按需打开唱名或拍数。
            </li>
          ) : (
            <li>
              入门谱下方是拍数，& 读「和」，在两拍中间。「–」表示保持余音。进阶谱点「显示拍数」就能对照着数。
            </li>
          )}
        </ol>
        <div className="rhythm-guide">
          <h3>进阶谱怎么数拍？</h3>
          <p>
            4/4
            拍每小节数四拍。数字下的竖线叫符干，表示时值，不代表下扫。符干末尾带一个小钩，或两根符干用一道粗线相连，每音都弹半拍。
          </p>
          <RhythmKey />
          <p>右边的附点让时值多一半。弧线连着同弦同品的两个音时，只拨第一个，把两段时间加起来。</p>
        </div>
        <p className="hint">
          <Lightbulb />
          点谱上的音试听，按左右键逐音练，空格播放或暂停。音阶和自录片段末尾不足四拍时，按实际长度播放。
        </p>
        <Button
          variant="primary"
          fullWidth
          className="mt-4 h-12 rounded-[14px] text-[15px] font-semibold"
          onPress={() => show(null)}
        >
          试一试
        </Button>
      </>,
    ],
    achieved: [
      '学会了一课',
      <div className="celebrate">
        <PartyPopper />
        <h3>{lesson.title}</h3>
        <p>
          你已经学会了 {done.length} / {lessons.length} 课。
          {done.length === lessons.length ? '把第 7 课再弹一遍，听听你的指弹。' : lesson.target}
        </p>
        <Button
          variant="primary"
          fullWidth
          className="mt-4 h-12 rounded-[14px] text-[15px] font-semibold"
          onPress={() => (index === lessons.length - 1 ? show(null) : select(index + 1))}
        >
          {index === lessons.length - 1 ? '继续练习' : '下一课 · ' + lessons[index + 1].title}
          <ArrowRight />
        </Button>
      </div>,
    ],
    route: ['选择课程', route],
  }

  const studyProps = {
    study,
    change: (patch: Partial<typeof initialStudy>) =>
      updateSaved((v) => ({ ...v, study: { ...v.study, ...patch } })),
    prefs,
    setPrefs: changePrefs,
    mode,
    setMode: (next: Display) => save({ mode: next }),
    tempos,
    saveTempo: (key: string, n: number) => save({ tempos: { ...tempos, [key]: n } }),
    touch,
    blocked: !!modal,
    help: () => open('help'),
    report,
    onActive: setStudying,
  }
  return (
    <>
      <header className="border-border/80 sticky top-0 z-30 border-b bg-white/85 backdrop-blur-md">
        <div className="nav-inner">
          <button className="brand" onClick={() => goPage('practice')}>
            <Brand />
            慢慢弹
          </button>
          <nav>
            {pages.map(({ id, title, icon: Icon }) => (
              <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => goPage(id)}>
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          <div className="nav-end">
            <PracticeClock />
            <i />
            <button aria-label="练习设置" title="练习设置" className="tool" onClick={() => open('settings')}>
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      {blocked && (
        <Alert status="warning" className="mx-auto mt-3 w-[var(--shell)] rounded-2xl">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>当前浏览器禁止存储，关闭页面后进度可能丢失。</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {page === 'practice' ? (
        <main>
          <aside className="card">{route}</aside>
          <div className="practice">
            <div className="mobile-route">
              <button className="text-action" onClick={() => open('route')}>
                <List />
                学习路线 · {index + 1} / {lessons.length}
                <ChevronRight />
              </button>
              <button className="text-action" onClick={() => open('lesson')}>
                <BookOpen />
                本课讲解
              </button>
            </div>
            <div className="intro">
              <div className="intro-text">
                <div>
                  <Chip color="accent" variant="soft" size="sm">
                    第 {fmt(index + 1)} 课
                  </Chip>
                  <h1>{lesson.title}</h1>
                </div>
                <p>
                  {lesson.intro}
                  <button className="text-action" onClick={() => open('lesson')}>
                    <BookOpen />
                    本课讲解
                  </button>
                </p>
              </div>
              <button
                className={'mark' + (doneHere ? ' learned' : '')}
                title={doneHere ? '取消学会标记' : lesson.target}
                onClick={mark}
              >
                {doneHere ? <CircleCheck /> : <Check />}
                {doneHere ? '已学会' : '标记学会'}
              </button>
            </div>
            <Board
              notes={peek ? [peek] : step.notes}
              marks={
                step.chord ? shapes[step.chord].filter((p) => p.fret) : lesson.steps.flatMap((s) => s.notes)
              }
              mode={mode}
              setMode={(next) => save({ mode: next })}
              onPluck={tryPosition}
              chord={step.chord}
              startNote={step.startNote}
              kept={peek ? undefined : step.kept}
              resetPeek={peek ? () => seek(cursor) : undefined}
            />
            <Score
              key={lesson.id}
              lesson={lesson}
              player={{
                ...player,
                seek: (i, listen) => {
                  touch()
                  seek(i, listen)
                },
              }}
              tempo={tempo}
              setTempo={(n) => save({ tempos: { ...tempos, [lesson.id]: n } })}
              help={() => open('help')}
              prefs={prefs}
              setPrefs={changePrefs}
            />
            <div className="under">
              <span className="shortcut">
                <Kbd>空格</Kbd> 播放 / 暂停 <i />
                <Kbd>←</Kbd>
                <Kbd>→</Kbd> 逐音练习
              </span>
              <button className="mobile-help text-action" onClick={() => open('help')}>
                <CircleHelp />
                跟练帮助
              </button>
              <div className="next">
                {index > 0 && (
                  <button onClick={() => select(index - 1)}>
                    <ChevronLeft />
                    上一课
                  </button>
                )}
                {index + 1 < lessons.length ? (
                  <button onClick={() => select(index + 1)}>
                    下一课
                    <ChevronRight />
                  </button>
                ) : (
                  <button onClick={() => goPage('explore')}>
                    指板探索
                    <ArrowRight />
                  </button>
                )}
              </div>
            </div>
            <WaitBar lesson={lesson} player={player} />
            <div className="goal-line">
              <ListMusic />
              <strong>本课目标</strong>
              {lesson.target}
            </div>
          </div>
        </main>
      ) : page === 'library' ? (
        <Library {...studyProps} />
      ) : page === 'training' ? (
        <Fundamentals {...studyProps} />
      ) : page === 'chords' ? (
        <ChordBook {...studyProps} />
      ) : page === 'tuner' ? (
        <Tuner sound={player.sound} touch={touch} blocked={!!modal} />
      ) : page === 'metronome' ? (
        <Metronome
          options={metronome}
          update={(next) => save({ metronome: next })}
          volume={prefs.volume}
          setVolume={(volume) => changePrefs({ ...prefs, volume })}
          running={metroRunning}
          setRunning={setMetroRunning}
          blocked={!!modal}
          report={report}
        />
      ) : page === 'solfege' ? (
        <Solfege
          {...studyProps}
          singing={singing}
          update={(patch) => updateSaved((s) => ({ ...s, singing: { ...s.singing, ...patch } }))}
        />
      ) : page === 'explore' ? (
        <Explore player={player} touch={touch} />
      ) : page === 'guide' ? (
        <Guidebook go={select} sound={player.sound} />
      ) : (
        <ClipStudio
          lesson={lesson}
          player={player}
          clips={clips}
          index={clipIndex}
          touch={touch}
          mode={mode}
          setMode={(next) => save({ mode: next })}
          replace={(nextClips, nextIndex) => save({ clips: nextClips, clipIndex: nextIndex })}
          prefs={prefs}
          setPrefs={changePrefs}
          tempo={tempo}
          setTempo={(n) => save({ tempos: { ...tempos, [lesson.id]: n } })}
          help={() => open('help')}
        />
      )}
      {modal && (
        <Modal title={dialogs[modal][0]} close={() => show(null)}>
          {dialogs[modal][1]}
        </Modal>
      )}
      <Toast.Provider placement="bottom" />
    </>
  )
}
