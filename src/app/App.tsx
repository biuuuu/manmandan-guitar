import { PhoneHome, PhoneNav } from './Phone'
import { usePhone, useLastRoom } from '../hooks/usePhone'
import { MixContext } from '../components/MixContext'
import { Mixer, Accompaniment } from '../components/Accompaniment'
import { Navigation } from './Navigation'
import { pathByPage, pageFromLocation, phoneParent, type Page } from './routes'
import { Alert, Button, Kbd, ProgressBar, Toast, toast } from '@heroui/react'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'wouter'
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Lightbulb,
  List,
  ListMusic,
  PartyPopper,
} from 'lucide-react'
import { CourseArt } from '../components/Art'
import { Board, type Display } from '../components/Board'
import { RhythmKey } from '../components/tab/TabSymbols'
import { Score } from '../components/Score'
import { ChordBook } from '../features/chords/ChordBook'
import { ClipStudio } from '../features/clips/Clip'
import { clipLesson } from '../features/clips/clipModel'
import { Explore } from '../features/explore/Explore'
import { Guide, Guidebook, Modal, Settings } from '../features/guide/Guide'
import { LibraryLoading } from '../features/library/LibraryLoading'
import { Metronome } from '../features/metronome/Metronome'
import { Solfege } from '../features/solfege/SolfegePage'
import { Tuner, WaitBar } from '../features/tuner/Tuner'
import { Fundamentals } from '../features/workshop/Workshop'
import { initialStudy } from '../features/workshop/workshopModel'
import { usePlayer, type Prefs } from '../hooks/player'
import { audio } from '../lib/audio'
import { equal, groups, lessons, shapes, type Position } from '../lib/music'
import { day, fmt } from './storage'
import { usePracticeStore } from './store'

// 曲谱体积较大，仅在进入曲库或续练页面时加载；离线单文件构建会自动合并。
const Library = lazy(() =>
  import('../features/library/Library').then(({ Library }) => ({ default: Library })),
)

// 文字说明、带图例的帮助和短提示各用合适的宽度，避免放大所有弹窗。
const dialogLayout = {
  settings: 'reading',
  help: 'notation',
  lesson: 'reading',
  achieved: 'compact',
  route: 'reading',
  tune: 'tuner',
} as const
type Dialog = keyof typeof dialogLayout | null

// 单独订阅今日计时，每秒更新只重渲染这一小块数字，不触发整棵页面重渲染。
function PracticeClock() {
  const clock = usePracticeStore((s) => s.saved.times[day()] ?? 0)
  return (
    <span className="time" title="播放和手动跟练的活跃时间">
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

// 切换到电脑布局时，手机栏目沿用同一地址。工具菜单先显示节拍器，调音只留顶栏入口。
const desktopPage: Partial<Record<Page, Page>> = {
  home: 'practice',
  tools: 'metronome',
  chordPractice: 'chords',
}

export function App() {
  const [location, navigate] = useLocation()
  const phone = usePhone()
  const routePage = pageFromLocation(location)
  const page = phone ? routePage : (desktopPage[routePage] ?? routePage)
  useLastRoom(page, phone)
  const index = usePracticeStore((s) => s.saved.index)
  const done = usePracticeStore((s) => s.saved.done)
  const prefs = usePracticeStore((s) => s.saved.prefs)
  const mode = usePracticeStore((s) => s.saved.mode)
  const tempos = usePracticeStore((s) => s.saved.tempos)
  const clips = usePracticeStore((s) => s.saved.clips)
  const clipIndex = usePracticeStore((s) => s.saved.clipIndex)
  const study = usePracticeStore((s) => s.saved.study)
  const singing = usePracticeStore((s) => s.saved.singing)
  const mix = usePracticeStore((s) => s.saved.mix)
  useEffect(() => audio.setMix(mix), [mix])
  const metronome = usePracticeStore((s) => s.saved.metronome)
  // 在应用层同步，直接进入任一练习页也能沿用上次选择的节拍音色。
  useEffect(() => {
    audio.setClick(metronome.sound, metronome.clickMuted ? 0 : metronome.clickVolume / 100)
  }, [metronome.sound, metronome.clickMuted, metronome.clickVolume])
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
  const player = usePlayer(lesson, tempo, prefs, report, page === 'clips' ? undefined : 'course:' + lesson.id)
  const { cursor, peek, running, seek, pause, toggle, explore } = player
  const step = lesson.steps[cursor]
  // 调音器在原页面上方打开，关闭时不更换路由，也不重新挂载曲谱。
  function closeDialog() {
    if (modal === 'tune') pause()
    show(null)
  }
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
    // 旧书签复用顶栏调音弹窗，关闭后留在练习室，不再维护第二个调音页面。
    const tunerLink = location === '/tuner'
    if (prevPage.current === page && !tunerLink) return
    prevPage.current = page
    setMetroRunning(false)
    pause()
    show(tunerLink ? 'tune' : null)
    if (tunerLink) navigate(pathByPage.home, { replace: true })
  }, [page, pause, location, navigate])

  // 只在换页时恢复浏览位置。跨过手机断点或旋转屏幕不应将当前列表拉回顶部。
  const tabScroll = useRef<Partial<Record<Page, number>>>({})
  useLayoutEffect(() => {
    const previous = prevPage.current
    if (previous === page) return
    // 子页退回后切换栏目，再用浏览器“前进”进入旧子页时，上一级已被替换。
    const entry = window.history.state
    if (
      phone &&
      !phoneParent[previous] &&
      phoneParent[page] &&
      entry?.phoneFrom &&
      entry.phoneFrom !== previous
    ) {
      navigate(location, { replace: true, state: { ...entry, phoneFrom: previous } })
    }
    window.scrollTo(0, tabScroll.current[page] ?? 0)
  }, [page, phone, location, navigate])

  useEffect(() => {
    // 只累计实际播放或刚进行过拨弦操作的时间，切后台或阅读说明时暂停。
    const id = setInterval(() => {
      if (document.hidden || modal || (!active && Date.now() > activeUntil.current)) return
      tickClock()
    }, 1000)
    return () => clearInterval(id)
  }, [active, modal, tickClock])

  const select = (n: number) => {
    save({ index: n })
    if (page !== 'practice') return goPage('practice')
    pause()
    if (!phone && routePage === 'home') navigate(pathByPage.practice)
    show(null)
    window.scrollTo(0, 0)
  }
  function goPage(n: Page) {
    if (page === n) {
      if (phone && !phoneParent[n]) window.scrollTo(0, 0)
      return
    }
    setMetroRunning(false)
    pause()
    if (page === 'library' || (phone && !phoneParent[page])) tabScroll.current[page] = window.scrollY
    show(null)
    if (phone) {
      // 手机切栏目只替换当前地址，进入详情才增加历史记录。
      if (!phoneParent[n]) navigate(pathByPage[n], { replace: true })
      else navigate(pathByPage[n], { state: { phoneFrom: page } })
      return
    }
    // 电脑保留普通浏览历史。仅从曲库进入的详情可直接回退，外部链接打开时就地返回曲库。
    if (n === 'library' && (page === 'song' || page === 'clips')) {
      const entry = window.history.state
      if (entry?.fromLibrary || entry?.phoneFrom === 'library') window.history.back()
      else navigate(pathByPage.library, { replace: true })
      return
    }
    const fromLibrary = page === 'library' && (n === 'song' || n === 'clips')
    navigate(pathByPage[n], { state: fromLibrary ? { fromLibrary: true } : null })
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
        document.querySelector('[role="dialog"],.section-list,.loop-panel') ||
        e.target instanceof HTMLSelectElement ||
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
        const { startIndex, stopIndex } = player
        const delta = e.key === 'ArrowRight' ? 1 : -1
        seek(
          startIndex + ((cursor - startIndex + delta + (stopIndex - startIndex)) % (stopIndex - startIndex)),
        )
      } else if (e.key === 'Home') {
        e.preventDefault()
        seek(player.startIndex, false)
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
    tune: ['快速调音', <Tuner sound={player.sound} touch={touch} />],
    settings: [
      '练习设置',
      <Settings prefs={prefs} setPrefs={changePrefs}>
        <Accompaniment />
        <Mixer />
      </Settings>,
    ],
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
          {['song', 'practice', 'chords', 'chordPractice'].includes(page) && (
            <li>
              指板上的橙点是当前音，绿点是可以留在原位的手指。橙点带绿圈时，弹完也可以继续按住。换和弦或弹空弦时，跟着新提示调整手形。
              「指法」中的 1 到 4 依次代表食指、中指、无名指和小指。标明「数字为品位」时按品号找音。
            </li>
          )}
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
        {!phone && page !== 'solfege' && (
          <div className="desk-keys">
            <span>
              <Kbd>F</Kbd> 专注
            </span>
            <span>
              <Kbd>L</Kbd> 循环设置
            </span>
            <span>
              <Kbd>−</Kbd>
              <Kbd>+</Kbd> 调速
            </span>
            {page === 'song' && (
              <span>
                <Kbd>G</Kbd> 全谱 / 分段
              </span>
            )}
            <span>
              <Kbd>?</Kbd> 看谱帮助
            </span>
          </div>
        )}
        {page !== 'solfege' && (
          <p className="hint">
            点底栏的循环图标，选起止小节和提速方式。
            {phone ? '也可以长按起始小节，再点结束小节。' : '电脑上也可以用鼠标拖过几个小节选段。'}
          </p>
        )}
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
          点谱上的音试听。{phone ? '双指缩放，双击谱面空白处切换专注。' : '按左右键逐音练，空格播放或暂停。'}
          音阶和自录片段末尾不足四拍时，按实际长度播放。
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
    route: ['课程目录', route],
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
    go: goPage,
  }
  const phoneProps = { go: goPage, open, page, clock: <PracticeClock /> }
  return (
    <MixContext.Provider
      value={{
        prefs,
        setPrefs: changePrefs,
        mix,
        metro: metronome,
        setMix: (patch) => updateSaved((s) => ({ ...s, mix: { ...s.mix, ...patch } })),
        setMetro: (patch) => updateSaved((s) => ({ ...s, metronome: { ...s.metronome, ...patch } })),
      }}
    >
      {phone ? (
        <>
          <span hidden className="phone-mode" data-page={page} />
          {!['practice', 'song', 'training'].includes(page) && <PhoneNav {...phoneProps} />}
        </>
      ) : (
        <Navigation
          page={page}
          go={goPage}
          tune={() => open('tune')}
          settings={() => open('settings')}
          clock={<PracticeClock />}
        />
      )}
      {blocked && (
        <Alert status="warning" className="mx-auto mt-3 w-[var(--shell)] rounded-2xl">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>当前浏览器禁止存储，关闭页面后进度可能丢失。</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {page === 'home' || page === 'tools' ? (
        <PhoneHome {...phoneProps} />
      ) : page === 'practice' ? (
        <main className="lesson-room">
          <div className="practice">
            {!phone && (
              <div className="desk-lesson-head">
                <div className="lesson-line">
                  <button className="choose-course" onClick={() => open('route')} aria-haspopup="dialog">
                    <List />
                    课程目录
                    <span>第 {fmt(index + 1)} 课</span>
                    <ChevronDown />
                  </button>
                  <button onClick={() => open('lesson')}>
                    本课讲解
                    <ChevronRight />
                  </button>
                </div>
                <div className="lesson-head">
                  <h1>{lesson.title}</h1>
                  <WaitBar compact lesson={lesson} player={player} />
                </div>
              </div>
            )}
            <Score
              room={{
                shortcut: (
                  <button aria-label="课程目录" onClick={() => open('route')}>
                    <List />
                  </button>
                ),
                info: (
                  <>
                    <div className="phone-intro">
                      <strong>
                        第 {fmt(index + 1)} 课 · {lesson.title}
                      </strong>
                      <p>{lesson.target}</p>
                    </div>
                    <button className="phone-link" onClick={() => open('lesson')}>
                      本课讲解
                      <ChevronRight />
                    </button>
                    <WaitBar compact lesson={lesson} player={player} />
                  </>
                ),
                listening: (player.mic.active || player.mic.error || player.completed) && (
                  <WaitBar compact lesson={lesson} player={player} />
                ),
              }}
              board={
                <Board
                  player={player}
                  collapsible
                  notes={peek ? [peek] : step.notes}
                  marks={
                    step.chord
                      ? shapes[step.chord].filter((p) => p.fret)
                      : lesson.steps.flatMap((s) => s.notes)
                  }
                  mode={mode}
                  setMode={(next) => save({ mode: next })}
                  onPluck={tryPosition}
                  chord={step.chord}
                  startNote={step.startNote}
                  kept={peek ? undefined : step.kept}
                  resetPeek={peek ? () => seek(cursor) : undefined}
                />
              }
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
              <button
                className={'mark' + (doneHere ? ' learned' : '')}
                title={doneHere ? '取消学会标记' : lesson.target}
                onClick={mark}
              >
                {doneHere ? <CircleCheck /> : <Check />}
                {doneHere ? '已学会' : '标记学会'}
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

            {!phone && (
              <div className="goal-line">
                <ListMusic />
                <strong>本课目标</strong>
                {lesson.target}
              </div>
            )}
          </div>
        </main>
      ) : page === 'library' || page === 'song' ? (
        <Suspense fallback={<LibraryLoading song={page === 'song'} recent={study.recentSongs.length > 0} />}>
          <Library {...studyProps} playing={page === 'song'} />
        </Suspense>
      ) : page === 'training' ? (
        <Fundamentals {...studyProps} />
      ) : page === 'chords' || page === 'chordPractice' ? (
        <ChordBook key={page} {...studyProps} directoryOnly={phone && page === 'chords'} />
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
          browse={() => goPage('library')}
          tempo={tempo}
          setTempo={(n) => save({ tempos: { ...tempos, [lesson.id]: n } })}
          help={() => open('help')}
        />
      )}
      {modal && (
        <Modal layout={dialogLayout[modal]} title={dialogs[modal][0]} close={closeDialog}>
          {dialogs[modal][1]}
        </Modal>
      )}
      <Toast.Provider placement="bottom" />
    </MixContext.Provider>
  )
}
