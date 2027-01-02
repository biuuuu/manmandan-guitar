import { PhoneHeading, PhonePlayer, type PhoneRoom } from './mobile/PhonePlayer'
import { usePhone, useLandscape, useKeepAwake } from '../hooks/usePhone'
import { useScoreGestures } from '../hooks/useScoreGestures'
import { createPortal } from 'react-dom'
import { Accompaniment, BeatPanel, Mixer } from './Accompaniment'
import { useMix, useScoreClick } from './MixContext'
import { LoopPanel } from './LoopPanel'
import {
  cloneElement,
  type ReactElement,
  useCallback,
  useRef,
  useState,
  useEffect,
  useEffectEvent,
  type ReactNode,
  type CSSProperties,
} from 'react'
import {
  ChevronUp,
  CircleHelp,
  LocateFixed,
  Drum,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Music4,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { clampBpm, loc, pitch, strings, type Lesson } from '../lib/music'
import { type Player, type Prefs } from '../hooks/player'
import { useManualScroll } from '../hooks/useManualScroll'
import { MetronomeIcon } from './Art'
import { RhythmicTab, ScoreModes } from './RhythmicTab'
import { AppSlider } from './ui/AppSlider'
import { AppTooltip, type TooltipTarget } from './ui/AppTooltip'
import { tabStyleFor } from '../lib/notation'

type ScoreProps = {
  extra?: ReactNode
  board?: ReactElement<{ phoneBoard?: boolean; expandBoard?: () => void }>
  room?: PhoneRoom
  firstBar?: number
  fullScore?: boolean
  holdPage?: (first: number | null) => void
  lesson: Lesson
  advance?: (direction: number) => void
  player: Player
  tempo: number
  setTempo: (n: number) => void
  help: () => void
  prefs: Prefs
  setPrefs: (p: Prefs) => void
}

export function Score({
  lesson,
  player,
  tempo,
  setTempo,
  help,
  prefs,
  setPrefs,
  advance,
  extra,
  board,
  room,
  firstBar = 1,
  fullScore = false,
  holdPage,
}: ScoreProps) {
  const phone = usePhone()
  const landscape = useLandscape()
  const [fingers, showFingers] = useState(() => {
    if (new URLSearchParams(window.location.search).get('view') === '3d') return true
    try {
      const value = localStorage.getItem('manmandan:phone-fingers')
      return value === null ? !room?.pager || window.innerHeight >= 760 : value === '1'
    } catch {
      return true
    }
  })
  const [revealed, reveal] = useState(false)
  const { running, cursor, count, seek, toggle, peek } = player
  const { mix, metro } = useMix()
  const click = useScoreClick()
  const [popup, setPopup] = useState<'bpm' | 'volume' | 'loop' | 'click' | 'backing' | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [zoom, setZoom] = useState<1 | 1.2 | 1.4>(1)
  const [cardWidth, setCardWidth] = useState(0)
  // 播放器会随谱页长度变换位置。歌词开关放在外层，避免翻页时重新开启。
  const [showLyrics, setShowLyrics] = useState(true)
  const { loop, measures, chooseLoop, startIndex, stopIndex } = player
  const rangeLabel = loop
    ? loop.first === loop.last
      ? '第 ' + loop.first + ' 小节'
      : loop.first + '–' + loop.last + ' 小节'
    : ''
  const lastBar =
    firstBar +
    (lesson.barBeats?.length ??
      Math.ceil(lesson.steps.length / ((lesson.beatsPerBar ?? 4) * lesson.division))) -
    1
  const drag = useRef<number | null>(null)
  const dragEnded = useRef(false)
  const barNumber = (target: EventTarget | null) => {
    const bar = target instanceof Element ? target.closest('.bar') : null
    if (!bar || !cardRef.current?.contains(bar)) return null
    return firstBar + [...cardRef.current.querySelectorAll('.score-grid .bar')].indexOf(bar)
  }
  // 鼠标拖动与手机长按都使用整曲小节编号，分页后仍指向同一段。
  const selectRange = (first: number, last: number) => {
    chooseLoop({
      first,
      last,
      every: loop?.every ?? 0,
      increment: loop?.increment ?? 5,
      ceiling: loop?.ceiling ?? Math.min(140, tempo + 30),
    })
  }
  function stepBy(delta: number) {
    if (advance) return advance(delta)
    const span = stopIndex - startIndex
    if (span) seek(startIndex + ((cursor - startIndex + delta + span) % span))
  }
  const ref = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      const target = e.target as Element | null
      if (ref.current?.contains(target) || target?.closest('[data-slot="select-popover"], [role="listbox"]'))
        return
      setPopup(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (expanded && e.key === 'Tab' && !document.querySelector('[role="dialog"]')) {
        const controls = [cardRef.current, ref.current].flatMap((el) =>
          el
            ? [...el.querySelectorAll<HTMLElement>('button:not(:disabled),select,input')].filter(
                (b) => b.offsetWidth,
              )
            : [],
        )
        const index = controls.indexOf(document.activeElement as HTMLElement)
        if (controls.length) {
          e.preventDefault()
          controls[(index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length].focus()
        }
      }
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"], [data-chord-preview]')) return
      if (popup) setPopup(null)
      else if (expanded) {
        setExpanded(false)
        setZoom(1)
      }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [popup, expanded])
  useEffect(() => {
    const el = cardRef.current
    const update = () => {
      if (el) {
        const cs = getComputedStyle(el)
        setCardWidth(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))
      }
    }
    update()
    const observer = new ResizeObserver(update)
    if (el) observer.observe(el)
    return () => observer.disconnect()
  }, [expanded])
  useEffect(() => {
    if (!expanded) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [expanded])
  useEffect(() => {
    const root = cardRef.current
    if (!root) return
    root.querySelectorAll('.score-grid .bar').forEach((bar, i) => {
      const n = firstBar + i
      bar.classList.toggle('loop-selected', !!loop && n >= loop.first && n <= loop.last)
      bar.classList.toggle('loop-muted', !!loop && (n < loop.first || n > loop.last))
    })
  }, [firstBar, loop, lesson, prefs.tabStyle, expanded, cardWidth, zoom])
  const playing = running || player.mic.active
  const immersive = phone && (landscape || expanded) && running && !revealed
  useKeepAwake(phone && (playing || expanded))
  useEffect(() => {
    if (!running || !revealed) return
    const id = window.setTimeout(() => reveal(false), 4200)
    return () => window.clearTimeout(id)
  }, [running, revealed])
  function focusScore(stand = false) {
    if (stand) room?.showFull?.()
    setZoom(stand ? 1.4 : 1)
    setExpanded(!expanded)
    reveal(false)
  }
  const gestures = useScoreGestures({
    phone,
    zoom,
    setZoom,
    barNumber,
    selectRange,
    focus: focusScore,
    blank: () => reveal(!revealed),
    pause: player.pause,
  })
  useEffect(() => {
    cardRef.current?.querySelectorAll('.score-grid .bar').forEach((bar, i) => {
      bar.classList.toggle('loop-anchor', phone && i + firstBar === gestures.anchor)
    })
  }, [gestures.anchor, firstBar, lesson, phone, cardWidth, zoom, prefs.tabStyle])
  const { manual, resume } = useManualScroll(playing)
  useEffect(() => {
    // 分页模式下同时锁定正在读的这一页。播放器仍然按整首曲子的坐标前进。
    holdPage?.(manual && !fullScore ? firstBar : null)
  }, [manual, fullScore, firstBar, holdPage])
  const followBar = useCallback(
    (force = false) => {
      const card = cardRef.current
      const bar = card?.querySelector<HTMLElement>('.beat.selected')?.closest('.bar')
      if (!bar || !card) return
      // 只沿纵轴跟随，给顶部工具栏、和弦图及底部播放器都留出位置。
      const head = card.querySelector('.card-heading')!
      const nav = expanded ? 0 : (document.querySelector('.site-head')?.getBoundingClientRect().height ?? 0)
      const top = nav + (phone || fullScore ? head.getBoundingClientRect().height : 0)
      const bottom = ref.current?.getBoundingClientRect().top ?? window.innerHeight
      // 观察手势时保留镜头位置。用户主动点回当前小节时仍可恢复跟谱。
      const viewer = card.querySelector('.g3-stage')?.getBoundingClientRect()
      if (!force && viewer && Math.min(viewer.bottom, bottom) - Math.max(viewer.top, top) > 80) return
      const rect = bar.getBoundingClientRect()
      const start = bar.querySelector('.tab-chord')?.getBoundingClientRect().top ?? rect.top - 26
      if (!force && start >= top && rect.bottom + 60 < bottom) {
        // 笔记本上偶尔只差几行就能同时看清谱和指板。只补足被底栏遮住的部分，始终优先保留当前谱行。
        if (playing && !phone && !fullScore && !expanded) {
          const board = card.querySelector('.playing-board .instrument')?.getBoundingClientRect()
          const shift = board ? board.bottom + 12 - bottom : 0
          if (shift >= 1 && start - shift >= top + 6) window.scrollBy({ top: shift })
        }
        return
      }
      const delta = (rect.top + rect.bottom - top - bottom) / 2
      if (expanded) card.scrollBy({ top: delta })
      else window.scrollBy({ top: delta })
    },
    [expanded, fullScore, phone, playing],
  )
  function locate() {
    resume()
    followBar(true)
  }
  // 分页时游标相对当前页，播放器的 measures 则从曲首计数。跨小节再定位，避免逐拍抢滚动。
  const songCursor = cursor + (measures[firstBar - 1]?.start ?? 0)
  const measure = measures.findIndex((m) => songCursor < m.end)
  const showBoard = fingers && !fullScore && !expanded
  function setBoard(next: boolean) {
    if (next) {
      if (fullScore) room?.segment?.()
      if (expanded) setZoom(1)
      setExpanded(false)
    }
    showFingers(next)
    try {
      localStorage.setItem('manmandan:phone-fingers', next ? '1' : '0')
    } catch {
      /* 仅保存本次偏好。 */
    }
  }
  function toggleBoard() {
    setBoard(!showBoard)
    if (!showBoard)
      requestAnimationFrame(() =>
        cardRef.current?.querySelector('.playing-board')?.scrollIntoView({ block: 'nearest' }),
      )
  }
  const previousView = useRef({ measure, fullScore, expanded, zoom })
  useEffect(() => {
    const prev = previousView.current
    previousView.current = { measure, fullScore, expanded, zoom }
    // 自由翻谱时点暂停，屏幕应留在原处。只对主动切换视图或跳转小节重新定位。
    const moved =
      prev.fullScore !== fullScore ||
      (fullScore && (prev.measure !== measure || prev.expanded !== expanded || prev.zoom !== zoom))
    if (manual || (!playing && !moved)) return
    const frame = requestAnimationFrame(() => followBar())
    return () => cancelAnimationFrame(frame)
  }, [measure, fullScore, expanded, playing, manual, firstBar, followBar, zoom, cardWidth])
  const scoreWidth = expanded || phone ? cardWidth / zoom : cardWidth
  const wideExpanded = scoreWidth >= 1020
  const speed = (n: number) => setTempo(clampBpm(n))
  const [quiet, setQuiet] = useState(false)
  useEffect(() => {
    if (phone || !running || popup) return
    // 不移动谱面或按钮，停止操作后只淡出辅助项，鼠标和键盘都能立即唤回。
    let timer: number
    function wake() {
      setQuiet(false)
      clearTimeout(timer)
      timer = window.setTimeout(() => setQuiet(true), 3000)
    }
    wake()
    window.addEventListener('pointermove', wake)
    window.addEventListener('keydown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [phone, running, popup])
  // 曲谱快捷键读取当前速度与分页状态，编辑输入框和操作弹层时交还键盘。
  const shortcut = useEffectEvent((e: KeyboardEvent) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      !cardRef.current?.offsetWidth ||
      (e.target instanceof Element &&
        e.target.closest('input,select,textarea,[contenteditable=true],[role=slider]')) ||
      document.querySelector(
        '[role=dialog],[role=listbox],.section-list,.bar-picker-panel,[data-chord-preview]',
      )
    )
      return
    const key = e.key.toLowerCase()
    if (popup && (key !== 'l' || popup !== 'loop')) return
    if (key === '-' || key === '=' || key === '+') speed(tempo + (key === '-' ? -5 : 5))
    else if (e.repeat) return
    else if (key === 'f') focusScore()
    else if (key === 'l') setPopup(popup === 'loop' ? null : 'loop')
    else if (key === 'g' && room?.showFull) {
      if (fullScore) room.segment?.()
      else room.showFull()
    } else if (key === '?') help()
    else return
    e.preventDefault()
  })
  useEffect(() => {
    if (phone) return
    const onKey = (event: KeyboardEvent) => shortcut(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phone])
  const style = tabStyleFor(lesson, prefs.tabStyle)
  // 短课的循环范围放在谱面工具行，避免开启循环后把最下方琴弦挤到底栏后面。
  const inlineRange = !phone && !extra && !expanded
  const rangeStatus = loop && (
    <div className="range-status" title={'循环 ' + rangeLabel}>
      <Repeat />
      <span className="range-full">
        循环 {rangeLabel}
        {loop.every > 0 && ' · 每 ' + loop.every + ' 遍加 ' + loop.increment + ' BPM'}
      </span>
      <span className="range-short">
        {loop.first}
        {loop.last !== loop.first && '–' + loop.last}
      </span>
    </div>
  )
  const tab =
    style === '入门' && !lesson.barBeats ? (
      <Tablature showLyrics={!phone || showLyrics} lesson={lesson} cursor={cursor} peek={peek} seek={seek} />
    ) : (
      <RhythmicTab
        lesson={lesson}
        cursor={cursor}
        peek={peek}
        seek={seek}
        prefs={prefs}
        setPrefs={setPrefs}
        showLyrics={showLyrics}
        onShowLyrics={setShowLyrics}
        wideExpanded={wideExpanded}
        desktopFull={fullScore && !phone}
        scoreWidth={scoreWidth}
        firstBar={firstBar}
      />
    )
  return (
    <>
      {expanded && <div aria-hidden className="score-backdrop" onClick={() => setExpanded(false)} />}
      <section
        ref={cardRef}
        {...gestures.handlers}
        onContextMenu={(e) => {
          if (phone && (e.target as Element).closest('.score-grid')) e.preventDefault()
        }}
        onPointerDown={(e) => {
          dragEnded.current = false
          drag.current = e.pointerType === 'mouse' && e.button === 0 ? barNumber(e.target) : null
        }}
        onPointerUp={(e) => {
          const to = barNumber(e.target),
            from = drag.current
          drag.current = null
          if (to !== null && from !== null && to !== from) {
            dragEnded.current = true
            selectRange(Math.min(to, from), Math.max(to, from))
          }
        }}
        onClickCapture={(e) => {
          gestures.intercept(e)
          if (dragEnded.current) {
            dragEnded.current = false
            if (e.detail) {
              e.preventDefault()
              e.stopPropagation()
            }
          }
        }}
        className={
          'card score-card score-workspace' +
          (phone ? ' phone-score' : '') +
          (immersive ? ' immersive' : '') +
          (fullScore ? ' full-score' : '') +
          (manual ? ' manual-scroll' : '') +
          (expanded ? ' expanded' : '') +
          (wideExpanded ? ' wide-expanded' : '')
        }
        data-notation={style}
        data-density={prefs.tabDensity}
        data-quiet={(!phone && quiet && running && !popup) || undefined}
        data-compact={(phone && scoreWidth > 0 && scoreWidth < 265) || undefined}
        style={expanded || phone ? ({ '--score-zoom': zoom } as CSSProperties) : undefined}
      >
        {phone ? (
          <div className="card-heading phone-heading">
            <PhoneHeading
              room={room}
              lesson={lesson}
              expanded={expanded}
              focus={focusScore}
              zoom={zoom}
              setZoom={setZoom}
              lyrics={showLyrics}
              toggleLyrics={() => setShowLyrics(!showLyrics)}
              help={help}
              stepBy={stepBy}
            />
            {room?.listening}
            {gestures.anchor !== null && (
              <div className="phone-selecting" role="status">
                第 {gestures.anchor} 小节起，点选循环终点<button onClick={gestures.clear}>取消</button>
              </div>
            )}
          </div>
        ) : (
          <div className="card-heading">
            {expanded && <strong className="focus-title">{lesson.title}</strong>}
            <div className="score-title">
              <h2>
                <Music4 />
                六线谱
                {style === '入门' &&
                  !lesson.barBeats &&
                  lesson.steps.length % ((lesson.beatsPerBar ?? 4) * lesson.division) === 0 && (
                    <span className="meter">{lesson.beatsPerBar ?? 4}/4</span>
                  )}
                {!!lesson.capo && <span className="meter capo-pill">夹第 {lesson.capo} 品</span>}
              </h2>
              <ScoreModes lesson={lesson} prefs={prefs} setPrefs={setPrefs} />
            </div>
            {extra}
            {fullScore &&
              (manual ? (
                <span className="locate-bar">自由翻谱</span>
              ) : (
                <button
                  className="locate-bar"
                  aria-label="定位当前小节"
                  title="定位当前小节"
                  onClick={locate}
                >
                  <LocateFixed />
                  <span>定位当前</span>
                </button>
              ))}
            {inlineRange && rangeStatus}
            <div className="score-actions">
              {expanded && (
                <div className="score-zoom" role="group" aria-label="放大倍数">
                  {([1, 1.2, 1.4] as const).map((level) => (
                    <button key={level} aria-pressed={zoom === level} onClick={() => setZoom(level)}>
                      {Math.round(level * 100)}%
                    </button>
                  ))}
                </div>
              )}
              <button
                className="help"
                aria-label={expanded ? '退出放大' : '放大线谱'}
                aria-pressed={expanded}
                title={expanded ? '退出专注（Esc）' : '专注（F）'}
                aria-keyshortcuts="F"
                onClick={() => focusScore()}
              >
                {expanded ? <Minimize2 /> : <Maximize2 />}
                <span>{expanded ? '退出专注' : '专注'}</span>
              </button>
              <button
                className="help"
                aria-label="怎么看谱"
                title="怎么看谱与快捷键（?）"
                aria-keyshortcuts="?"
                onClick={help}
              >
                <CircleHelp />
                <span>怎么看谱</span>
              </button>
            </div>
          </div>
        )}
        {!phone && !inlineRange && rangeStatus}
        {tab}
        {phone && board
          ? cloneElement(board, { phoneBoard: showBoard, expandBoard: () => setBoard(true) })
          : board}
        {/* 底栏脱离谱面的滚动与缩放容器，翻页或切换指板不会移动播放键。 */}
        {createPortal(
          <div
            className={
              'transport play-dock' +
              (phone ? ' phone-dock' : '') +
              (immersive ? ' immersive' : '') +
              (expanded ? ' in-focus' : '')
            }
            ref={ref}
            role="group"
            aria-label="跟练控制"
          >
            {manual && playing && !popup && (
              <button className="resume-follow" onClick={locate} aria-label="跟随播放">
                <LocateFixed /> 跟随播放
                {measure >= 0 && <span>第 {measure + 1} 小节</span>}
              </button>
            )}
            {phone ? (
              <>
                <PhonePlayer
                  player={player}
                  speed={speed}
                  tempo={tempo}
                  original={lesson.tempo}
                  first={firstBar}
                  last={Math.min(lastBar, measures.length)}
                  current={Math.max(1, measure + 1)}
                  progress={Math.max(0, songCursor + 1) / (measures.at(-1)?.end || 1)}
                  board={board ? showBoard : undefined}
                  toggleBoard={toggleBoard}
                  stepBy={stepBy}
                />
                {immersive && (
                  <button className="phone-reveal" aria-label="显示控制栏" onClick={() => reveal(true)}>
                    <ChevronUp />
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="speed-block">
                  <div className="stepper">
                    <button
                      aria-label="减慢 5 BPM"
                      title="减慢 5 BPM（−）"
                      onClick={() => speed(tempo - 5)}
                      disabled={tempo <= 30}
                    >
                      <Minus />
                    </button>
                    <button
                      className="bpm"
                      aria-label="调节速度"
                      title="调节速度"
                      onClick={() => setPopup(popup === 'bpm' ? null : 'bpm')}
                    >
                      {player.effectiveTempo} <span>BPM</span>
                    </button>
                    <button
                      aria-label="加快 5 BPM"
                      title="加快 5 BPM（+）"
                      onClick={() => speed(tempo + 5)}
                      disabled={tempo >= 140}
                    >
                      <Plus />
                    </button>
                  </div>
                  {popup === 'bpm' && (
                    <div className="bubble">
                      <div className="flex flex-col gap-2.5 text-[14px] font-medium">
                        <span>每分钟 {tempo} 拍</span>
                        <AppSlider label="速度" min={30} max={140} value={tempo} onChange={speed} />
                      </div>
                      <button className="text-action" onClick={() => speed(lesson.tempo)}>
                        恢复本课速度
                      </button>
                    </div>
                  )}
                </div>
                <div className="center-controls">
                  <button
                    className="skip"
                    title="上一个音（←）"
                    aria-label="上一个音"
                    onClick={() => stepBy(-1)}
                  >
                    <SkipBack />
                  </button>
                  <button
                    className="play"
                    title={running ? '暂停（空格）' : '播放（空格）'}
                    aria-label={running ? '暂停' : '播放'}
                    onClick={toggle}
                  >
                    {count ? <strong>{count}</strong> : running ? <Pause /> : <Play />}
                  </button>
                  <button
                    className="skip"
                    title="下一个音（→）"
                    aria-label="下一个音"
                    onClick={() => stepBy(1)}
                  >
                    <SkipForward />
                  </button>
                </div>
                <div className="sound-controls">
                  <button
                    className="tool"
                    aria-label="循环播放"
                    aria-keyshortcuts="L"
                    title={(loop ? '循环 ' + rangeLabel : '循环播放') + '（L）'}
                    aria-pressed={!!loop || prefs.loop}
                    aria-expanded={popup === 'loop'}
                    onClick={() => setPopup(popup === 'loop' ? null : 'loop')}
                  >
                    <Repeat />
                    <span className="loop-label">{rangeLabel || '循环'}</span>
                  </button>
                  {popup === 'loop' && (
                    <LoopPanel
                      legacy={prefs.loop}
                      player={player}
                      first={firstBar}
                      last={Math.min(lastBar, measures.length)}
                      tempo={tempo}
                      apply={(v) => {
                        chooseLoop(v)
                        if (prefs.loop) setPrefs({ ...prefs, loop: false })
                        setPopup(null)
                      }}
                    />
                  )}
                  <button
                    className="tool mix-trigger"
                    title={
                      click.enabled
                        ? '随谱打拍 · ' + metro.sound + ' · ' + click.level + '%'
                        : '随谱打拍已关闭'
                    }
                    aria-label="随谱打拍"
                    aria-pressed={click.enabled}
                    aria-expanded={popup === 'click'}
                    onClick={() => setPopup(popup === 'click' ? null : 'click')}
                  >
                    <MetronomeIcon />
                    <span>打拍</span>
                  </button>
                  {popup === 'click' && (
                    <div className="bubble mix-popover">
                      <BeatPanel
                        close={() => setPopup(null)}
                        running={running}
                        listening={player.mic.active}
                      />
                    </div>
                  )}
                  <button
                    className="tool mix-trigger"
                    aria-label="节奏伴奏"
                    title={mix.enabled ? '伴奏 · ' + mix.style : '节奏伴奏已关闭'}
                    aria-expanded={popup === 'backing'}
                    data-active={mix.enabled && mix.backingVolume > 0}
                    onClick={() => setPopup(popup === 'backing' ? null : 'backing')}
                  >
                    <Drum />
                    <span>伴奏</span>
                  </button>
                  {popup === 'backing' && (
                    <div className="bubble mix-popover">
                      <Accompaniment close={() => setPopup(null)} />
                    </div>
                  )}
                  <button
                    className="tool"
                    title="音量"
                    aria-label="音量"
                    aria-expanded={popup === 'volume'}
                    onClick={() => setPopup(popup === 'volume' ? null : 'volume')}
                  >
                    {prefs.volume ? <Volume2 /> : <VolumeX />}
                  </button>
                  {popup === 'volume' && (
                    <div className="bubble mix-popover">
                      <Mixer close={() => setPopup(null)} />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
      </section>
    </>
  )
}

// 同一份步骤驱动六根谱线与指板。唱名练习按真实音数分组，末组不足四拍时不补空音。
export function Tablature({
  lesson,
  cursor,
  peek,
  seek,
  showLyrics = true,
  syllables = false,
}: {
  lesson: Lesson
  showLyrics?: boolean
  syllables?: boolean
} & Pick<Player, 'cursor' | 'peek' | 'seek'>) {
  const division = lesson.division,
    beatsPerBar = lesson.beatsPerBar ?? 4,
    len = division * beatsPerBar
  const bars = Math.ceil(lesson.steps.length / len)
  const hasLyrics = showLyrics && lesson.steps.some((s) => !!s.lyric)
  const [tip, setTip] = useState<TooltipTarget | null>(null)
  const dismissTip = useCallback(() => setTip(null), [])
  return (
    <>
      <div
        className={
          'score-grid' +
          (lesson.steps.length > 8 ? ' long' : '') +
          (len >= 16 ? ' dense' : '') +
          (hasLyrics ? ' with-lyrics' : '') +
          (lesson.steps[0].chord ? ' with-chord' : '')
        }
      >
        {Array.from({ length: bars }, (_, bar) => (
          <div className="bar" key={bar} style={{ flex: Math.min(len, lesson.steps.length - bar * len) }}>
            <div className="tab-label" aria-hidden="true">
              <span>T</span>
              <span>A</span>
              <span>B</span>
            </div>
            <div className="staff">
              <div className="lines">
                {strings.map((s) => (
                  <i key={s} />
                ))}
              </div>
              {lesson.steps.slice(bar * len, (bar + 1) * len).map((step, j) => {
                const i = bar * len + j
                const playing = cursor === i && !peek
                const tipTitle = step.rest
                  ? '休止'
                  : step.hold
                    ? '延音 · 不再拨弦'
                    : ((step.chordLabel ?? step.chord) ? (step.chordLabel ?? step.chord) + ' · ' : '') +
                      step.notes.map(loc).join(' + ')
                const tipMeta =
                  (step.lyric ? '「' + step.lyric + '」' : '') +
                    (syllables && !step.notes[0]?.unknownFret
                      ? (step.lyric ? ' · ' : '') + pitch(step.notes[0]).syllable
                      : '') || undefined
                return (
                  <button
                    key={i}
                    data-beat={i + 1}
                    className={'beat' + (playing ? ' selected' : '')}
                    aria-pressed={playing}
                    aria-label={
                      step.rest
                        ? '休止'
                        : step.hold
                          ? '延音，不再拨弦'
                          : '第 ' +
                            (i + 1) +
                            ' 个音，' +
                            step.notes.map(loc).join(' 同时拨 ') +
                            (step.lyric ? '，歌词：' + step.lyric : '') +
                            (syllables && !step.notes[0]?.unknownFret
                              ? '，' + pitch(step.notes[0]).syllable
                              : '')
                    }
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'touch')
                        setTip({ el: e.currentTarget, title: tipTitle, meta: tipMeta })
                    }}
                    onPointerLeave={dismissTip}
                    onFocus={(e) => setTip({ el: e.currentTarget, title: tipTitle, meta: tipMeta })}
                    onBlur={dismissTip}
                    onClick={() => seek(i)}
                  >
                    {(step.chordLabel ?? step.chord) && j === 0 && (
                      <b className="chord-name">{step.chordLabel ?? step.chord}</b>
                    )}
                    {step.section && <b className="tab-section">{step.section}</b>}
                    {step.fermata && (
                      <span className="tab-fermata" title="延长音">
                        𝄐
                      </span>
                    )}
                    {step.technique === 'slide' && (
                      <span className="tab-tech slide" title="滑音">
                        sl.
                      </span>
                    )}
                    {step.technique === 'hammer' && (
                      <span className="tab-tech hammer" title="击弦">
                        H
                      </span>
                    )}
                    {step.technique === 'arp' && (
                      <span className="tab-tech arp" title="琶音（自低向高）">
                        ⇪
                      </span>
                    )}
                    {step.technique === 'strum' && (
                      <span className="tab-tech strum" title="AM 技巧 / 扫弦">
                        *↑
                      </span>
                    )}
                    <span className="beat-band" />
                    {step.rest ? (
                      <span className="tab-rest" aria-hidden>
                        <svg className="tab-rest-svg" viewBox="0 0 14 28">
                          <path
                            d="M5 3 L10 9 L5 14 L10 20 C8 19 6 19 5 21 C4 23 6 25 8 26"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    ) : step.stroke && step.technique !== 'strum' ? (
                      <span className={'tab-stroke-cell' + (step.stroke === 'up' ? ' up' : '')} aria-hidden>
                        {step.hold ? '–' : step.technique === 'arp' ? '⇪' : step.stroke === 'up' ? '↓' : '↑'}
                      </span>
                    ) : (
                      (step.hold ? step.notes.slice(0, 1) : step.notes).map((p) => (
                        <span
                          key={p.string}
                          className="tab-number"
                          style={{ '--string': p.string } as CSSProperties}
                        >
                          {step.hold ? '–' : p.harmonic ? `<${p.fret}>` : p.unknownFret ? '×' : p.fret}
                        </span>
                      ))
                    )}
                    <span className={'beat-label' + (division === 4 && j % 2 ? ' sub' : '')}>
                      {syllables && !step.notes[0]?.unknownFret
                        ? pitch(step.notes[0]).syllable
                        : syllables
                          ? ''
                          : division === 4
                            ? ['' + (Math.floor(j / 4) + 1), 'e', '&', 'a'][j % 4]
                            : j % division
                              ? '&'
                              : j / division + 1}
                    </span>
                    {showLyrics && step.lyric && (
                      <span className="tab-lyric" aria-hidden>
                        {step.lyric}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <AppTooltip target={tip} onDismiss={dismissTip} />
    </>
  )
}
