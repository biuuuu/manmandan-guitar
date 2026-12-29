import { useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AudioLines,
  Music2,
  BookOpen,
  BookMarked,
  ChevronRight,
  ChevronLeft,
  Check,
  CircleCheck,
  CircleHelp,
  Flame,
  Grid2X2,
  Guitar,
  LibraryBig,
  Target,
  Radio,
  ListMusic,
  Settings2,
  Lightbulb,
  List,
  PartyPopper,
  ArrowRight,
} from 'lucide-react'
import { Board, type Display } from './Board'
import { Guidebook, Settings, Guide, Modal } from './Guide'
import { Score } from './Score'
import { Explore } from './Explore'
import { blankClip, clipLesson, ClipStudio, type Clip } from './Clip'
import { Brand, CourseArt, MetronomeIcon } from './Art'
import { Metronome } from './Metronome'
import { defaultMetronome, type MetronomeSettings } from './rhythm'
import { defaults, usePlayer, type Prefs } from './player'
import { groups, lessons, shapes, equal, type Position, type ShapeName } from './music'
import { Library, Fundamentals, initialStudy } from './Workshop'
import { Tuner, WaitBar } from './Tuner'
import { ChordBook } from './ChordBook'
import { Solfege } from './SolfegePage'
import { initialSinging } from './solfege'
import { RhythmKey } from './RhythmicTab'
import './style.css'
import './workshop.css'
import './chord-book.css'
import './solfege.css'
import './notation.css'

const pages = [
  { id: 'practice', title: '练习室', icon: Guitar },
  { id: 'library', title: '练习曲库', icon: LibraryBig },
  { id: 'training', title: '基本功练习', icon: Target },
  { id: 'chords', title: '和弦库', icon: BookMarked },
  { id: 'tuner', title: '调音器', icon: Radio },
  { id: 'metronome', title: '节拍器', icon: MetronomeIcon },
  { id: 'solfege', title: 'Do Re Mi', icon: Music2 },
  { id: 'explore', title: '指板探索', icon: Grid2X2 },
  { id: 'guide', title: '乐理手册', icon: BookOpen },
  { id: 'clips', title: '我的片段', icon: ListMusic },
] as const
type Page = (typeof pages)[number]['id']
const fmt = (v: number) => String(v).padStart(2, '0')
const day = () => new Date().toDateString()
type Saved = {
  study: typeof initialStudy
  singing: typeof initialSinging
  index: number
  done: string[]
  mode: Display
  times: Record<string, number>
  prefs: Prefs
  metronome: MetronomeSettings
  tempos: Record<string, number>
  clips: Clip[]
  clipIndex: number
}
const key = 'manmandan:practice:v1'
const initial: Saved = {
  study: initialStudy,
  singing: initialSinging,
  index: 0,
  done: [],
  mode: '指法',
  times: {},
  prefs: defaults,
  metronome: defaultMetronome,
  tempos: {},
  clips: [blankClip(1)],
  clipIndex: 0,
}
type StoredStudy = Partial<typeof initialStudy> & {
  bookChord?: ShapeName
  first?: ShapeName
  pattern?: boolean
  part?: number
}
function load(): Saved {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null') as
      (Omit<Saved, 'study'> & { study?: StoredStudy }) | null
    if (data && lessons[data.index] && Array.isArray(data.done)) {
      // 兼容旧的专项训练记录。转换模式恢复原来的两只手形，单和弦练习沿用最后的选择。
      const { bookChord, first, part, pattern, ...study } = data.study ?? {}
      const previous = part === 2 ? first : part === 1 ? study.chord : bookChord
      const selected = previous ?? study.chord ?? initialStudy.chord
      const chord = Object.hasOwn(shapes, selected) ? selected : initialStudy.chord
      const chordMode = study.chordMode ?? (part === 2 ? '和弦转换' : pattern ? '分解和弦' : '逐弦检查')
      const second = study.second ?? initialStudy.second
      return {
        ...initial,
        ...data,
        study: {
          ...initialStudy,
          ...study,
          chord,
          chordMode,
          second:
            Object.hasOwn(shapes, second) && (chordMode !== '和弦转换' || second !== chord)
              ? second
              : chord === 'Am'
                ? 'C'
                : 'Am',
        },
        singing: { ...initialSinging, ...data.singing },
        metronome: { ...defaultMetronome, ...data.metronome },
        prefs: { ...defaults, ...data.prefs },
      }
    }
  } catch {
    /* 浏览器禁用本地存储时，仍允许本次练习。 */
  }
  return initial
}
type Dialog = 'settings' | 'help' | 'lesson' | 'achieved' | 'route' | null

function App() {
  const [saved, set] = useState(load)
  const [page, setPage] = useState<Page>('practice')
  const [metroRunning, setMetroRunning] = useState(false)
  const [studying, setStudying] = useState(false)
  const [modal, show] = useState<Dialog>(null)
  const [notice, report] = useState('')
  const [blocked, setBlocked] = useState(false)
  const { index, done, prefs, mode, times, tempos, clips, clipIndex } = saved
  const lesson = page === 'clips' ? clipLesson(clips[clipIndex]) : lessons[index]
  const tempo = tempos[lesson.id] ?? lesson.tempo
  const doneHere = done.includes(lesson.id)
  const clock = times[day()] ?? 0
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
  const save = (part: Partial<Saved>) => set((prev) => ({ ...prev, ...part }))
  const changePrefs = (prefs: Prefs) => save({ prefs })
  const touch = () => {
    activeUntil.current = Date.now() + 4500
  }

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(saved))
    } catch {
      setBlocked(true)
    }
  }, [saved])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => report(''), 2600)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => {
    // 只累计实际播放或刚进行过拨弦操作的时间，切后台或阅读说明时暂停。
    const id = setInterval(() => {
      if (document.hidden || modal || (!active && Date.now() > activeUntil.current)) return
      const d = day()
      set((s) => ({ ...s, times: { ...s.times, [d]: (s.times[d] ?? 0) + 1 } }))
    }, 1000)
    return () => clearInterval(id)
  }, [active, modal])

  const select = (n: number) => {
    pause()
    jump(0)
    save({ index: n })
    setPage('practice')
    show(null)
    window.scrollTo(0, 0)
  }
  const goPage = (n: Page) => {
    if (page === n) return
    setMetroRunning(false)
    pause()
    jump(0)
    setPage(n)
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
        <div className="progress">
          <i style={{ width: (done.length * 100) / lessons.length + '%' }} />
        </div>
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
        <button className="primary wide" onClick={() => show(null)}>
          试一试
        </button>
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
        <button
          className="primary wide"
          onClick={() => (index === lessons.length - 1 ? show(null) : select(index + 1))}
        >
          {index === lessons.length - 1 ? '继续练习' : '下一课 · ' + lessons[index + 1].title}
          <ArrowRight />
        </button>
      </div>,
    ],
    route: ['选择课程', route],
  }

  const studyProps = {
    study: saved.study,
    change: (patch: Partial<typeof initialStudy>) => set((v) => ({ ...v, study: { ...v.study, ...patch } })),
    prefs,
    setPrefs: changePrefs,
    mode,
    setMode: (mode: Display) => save({ mode }),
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
      <header>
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
            <span className="time" title="播放和手动跟练的活跃时间">
              <Flame />
              今日练习{' '}
              <b>
                {fmt(Math.floor(clock / 60))}:{fmt(clock % 60)}
              </b>
            </span>
            <i />
            <button aria-label="练习设置" title="练习设置" className="tool" onClick={() => open('settings')}>
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      {blocked && <div className="warning">当前浏览器禁止存储，关闭页面后进度可能丢失。</div>}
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
                  <span className="chip">第 {fmt(index + 1)} 课</span>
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
              setMode={(mode) => save({ mode })}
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
                <kbd>空格</kbd> 播放 / 暂停 <i />
                <kbd>←</kbd>
                <kbd>→</kbd> 逐音练习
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
          options={saved.metronome}
          update={(metronome) => save({ metronome })}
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
          singing={saved.singing}
          update={(patch) => set((s) => ({ ...s, singing: { ...s.singing, ...patch } }))}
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
          setMode={(mode) => save({ mode })}
          replace={(clips, clipIndex) => save({ clips, clipIndex })}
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
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
