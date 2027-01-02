import { usePhone } from '../../hooks/usePhone'
import { Sheet } from '../../components/mobile/Sheet'
import { Button, ToggleButton } from '@heroui/react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AppSelect } from '../../components/ui/AppSelect'
import { AppSlider } from '../../components/ui/AppSlider'
import {
  List,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Pause,
  Play,
  RotateCcw,
  CircleCheck,
  CircleHelp,
  Info,
} from 'lucide-react'
import { Modal } from '../guide/Guide'
import { Board } from '../../components/Board'
import { Score } from '../../components/Score'
import { BarPicker } from '../../components/BarPicker'
import { WaitBar } from '../tuner/Tuner'
import { usePlayer, type Player } from '../../hooks/player'
import { drills, chordNames, transitionHint, type ScoreDoc } from '../../lib/repertoire'
import { Diagram } from '../../components/ChordDiagram'
import { catalog } from '../../lib/chords'
import { songGrips } from '../../lib/fretting'
import { equal, shapes, type Lesson, type ShapeName, type Position } from '../../lib/music'
import { tabPageSizes, type TabPageSize } from '../../lib/notation'
import { measureRanges } from '../../lib/tablature'
import { useActivity, type StudyProps } from './workshopModel'
function hasLayers(song: ScoreDoc): boolean {
  return song.layers.length > 1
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

function sliceLesson(
  lesson: Lesson,
  measures: ReturnType<typeof measureRanges>,
  startBar: number,
  endBar: number,
): Lesson {
  // 拍号可以逐小节变化，按小节边界截取音符，同时把拍号和歌词对齐到片内位置。
  return {
    ...lesson,
    steps: lesson.steps.slice(
      measures[startBar]?.start ?? 0,
      measures[Math.min(endBar, measures.length) - 1]?.end ?? 0,
    ),
    ...(lesson.barBeats
      ? {
          beatsPerBar: lesson.barMeters?.[startBar] ?? lesson.beatsPerBar,
          barBeats: lesson.barBeats.slice(startBar, endBar),
          ...(lesson.barMeters ? { barMeters: lesson.barMeters.slice(startBar, endBar) } : {}),
        }
      : {}),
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
  props: StudyProps & {
    lesson: Lesson
    shortcut?: ReactNode
    song?: ScoreDoc
    chordHeader?: (player: Player) => ReactNode
  },
) {
  const { lesson, song, chordHeader, study, change, mode, setMode, prefs, setPrefs, touch, report, help } =
    props
  const phone = usePhone()
  const isChord = !!chordHeader
  const originalCapo = lesson.capo ?? 0
  const usesCapo = originalCapo > 0 && !study.practiceWithoutCapo.includes(song?.id ?? '')
  // 原谱的品号始终以琴枕或变调夹为起点。练习设置只改变发声与识别的音高。
  const practiceLesson = useMemo(
    () => (originalCapo && !usesCapo ? { ...lesson, capo: undefined } : lesson),
    [lesson, originalCapo, usesCapo],
  )
  const pageBars = song ? prefs.tabPageSize : 2
  // 全谱只切换当前曲目的显示范围，保留分页偏好和播放器的整曲坐标。
  const [fullScore, setFullScore] = useState(false)
  const [showIntro, setShowIntro] = useState(false)
  const [showCapoHelp, setShowCapoHelp] = useState(false)
  const [heldPage, holdPage] = useState<number | null>(null)
  const speedKey = song?.id ?? lesson.id
  const tempo = props.tempos[speedKey] ?? lesson.tempo
  const player = usePlayer(practiceLesson, tempo, prefs, report, (song ? 'song:' : 'study:') + speedKey)
  useActivity(player, props)
  const { cursor, peek, seek, pause, jump, measures, loop } = player
  const [customRange, setCustomRange] = useState<{ first: number; last: number } | null>(null)
  const currentBar = Math.max(
    0,
    measures.findIndex((m) => cursor < m.end),
  )
  // 手动翻谱只固定可见范围；换页、暂停或点谱时仍使用真实播放进度。
  const viewBar = !fullScore && heldPage && (player.running || player.mic.active) ? heldPage - 1 : currentBar
  const activeRange =
    customRange &&
    customRange.last <= measures.length &&
    viewBar >= customRange.first - 1 &&
    viewBar < customRange.last
      ? customRange
      : null
  const phrase = Math.floor(viewBar / pageBars)
  const firstBar = fullScore ? 0 : activeRange ? activeRange.first - 1 : phrase * pageBars
  const startBar = firstBar + 1
  const endBar = fullScore
    ? measures.length
    : activeRange
      ? activeRange.last
      : Math.min(firstBar + pageBars, measures.length)
  const barCount = endBar - firstBar
  const offset = measures[firstBar]?.start ?? 0
  const isolated = loop?.first === startBar && loop.last === endBar
  const loopLabel = isolated
    ? '取消单句循环'
    : barCount === 2
      ? '循环这两小节'
      : '循环这 ' + barCount + ' 小节'
  const sections = useMemo(() => {
    const list: { label: string; bar: number }[] = []
    measures.forEach((m, i) => {
      for (let k = m.start; k < m.end; k++) {
        const sec = practiceLesson.steps[k]?.section
        if (sec && list[list.length - 1]?.label !== sec) {
          list.push({ label: sec, bar: i + 1 })
          break
        }
      }
    })
    return list
  }, [measures, practiceLesson.steps])
  // 只切分显示内容。音频时钟、循环起止和持久化始终使用整曲坐标。
  const visible = useMemo(
    () => (fullScore ? practiceLesson : sliceLesson(practiceLesson, measures, firstBar, endBar)),
    [practiceLesson, measures, firstBar, endBar, fullScore],
  )
  const grips = useMemo(() => (song ? songGrips(practiceLesson.steps) : []), [song, practiceLesson.steps])
  // 全谱仍按当前练习页提示指法，避免把整首曲子的所有品位堆到指板上。
  const boardStart = fullScore ? measures[phrase * pageBars].start : offset
  const boardEnd = fullScore
    ? measures[Math.min((phrase + 1) * pageBars, measures.length) - 1].end
    : measures[endBar - 1].end
  const { pageMarks, maxFret } = useMemo(() => {
    // 原谱会将长音拆成多个播放格。每个弦位只标一次，并忽略休止格。
    const positions = new Map<string, Position>()
    let maxFret = 5
    for (let i = boardStart; i < boardEnd; i++) {
      const step = practiceLesson.steps[i]
      if (step.rest) continue
      // 伴奏手形有时比本页旋律更高，换拍时也保持同样的指板宽度。
      const grip = grips[i]
      if (grip && (i === boardStart || grip !== grips[i - 1])) {
        for (const p of grip.positions) maxFret = Math.max(maxFret, p.fret)
      }
      for (const pos of step.notes) {
        const key = pos.string + ':' + pos.fret
        if (!positions.has(key)) positions.set(key, pos)
        maxFret = Math.max(maxFret, pos.fret)
      }
    }
    return { pageMarks: [...positions.values()], maxFret }
  }, [practiceLesson.steps, grips, boardStart, boardEnd])
  const step = practiceLesson.steps[cursor]
  const grip = peek || player.preview ? undefined : grips[cursor]
  const shape = song || step?.rest ? undefined : step?.chord
  // 试听只借用逐弦谱的高亮，不移动跟练进度。分解和弦的顺序不同，试听时暂时取消选中。
  const preview = player.preview
  const scoreCursor =
    preview && isChord
      ? study.chordMode === '分解和弦'
        ? -1
        : visible.steps.findIndex((s) => !s.hold && s.notes[0]?.string === preview.pos.string)
      : cursor - offset
  function focus(on: boolean) {
    player.chooseLoop(
      on
        ? {
            first: startBar,
            last: endBar,
            every: loop?.every ?? 0,
            increment: loop?.increment ?? 5,
            ceiling: loop?.ceiling ?? Math.min(140, tempo + 30),
          }
        : null,
    )
  }
  function resizePage(tabPageSize: TabPageSize) {
    setCustomRange(null)
    setFullScore(false)
    setPrefs({ ...prefs, tabPageSize })
  }
  function go(n: number) {
    setCustomRange(null)
    const target = Math.max(0, Math.min(n * pageBars, measures.length - 1))
    const last = Math.min(target + pageBars, measures.length)
    if (!fullScore && loop && isolated) {
      player.chooseLoop({ ...loop, first: target + 1, last })
    } else seek(measures[target].start, false)
  }
  function stepPage(delta: number) {
    if (!activeRange) {
      go(phrase + delta)
      return
    }
    setCustomRange(null)
    const target = delta < 0 ? Math.max(0, firstBar - pageBars) : Math.min(measures.length - 1, endBar)
    const last = Math.min(target + pageBars, measures.length)
    if (loop && isolated) {
      player.chooseLoop({ ...loop, first: target + 1, last })
    } else seek(measures[target].start, false)
  }
  function selectRange(first: number, last: number, loopRange = false) {
    const a = Math.max(1, Math.min(first, last))
    const b = Math.min(measures.length, Math.max(first, last))
    setFullScore(false)
    setCustomRange({ first: a, last: b })
    if (loopRange) {
      player.chooseLoop({
        first: a,
        last: b,
        every: loop?.every ?? 0,
        increment: loop?.increment ?? 5,
        ceiling: loop?.ceiling ?? Math.min(140, tempo + 30),
      })
    } else {
      if (loop && isolated) player.chooseLoop(null)
      seek(measures[a - 1].start, false)
    }
  }
  function selectLayer(n: number) {
    if (n === study.layer) return
    pause()
    // 三层共用同一拍点，保留当前游标，局部循环时仍留在所选小节。
    jump(cursor)
    change({ layer: n, songLayers: { ...study.songLayers, [speedKey]: n } })
  }
  function selectCapo(on: boolean) {
    if (!song || on === usesCapo) return
    pause()
    const withoutCapo = study.practiceWithoutCapo
    change({
      practiceWithoutCapo: on ? withoutCapo.filter((id) => id !== song.id) : [...withoutCapo, song.id],
    })
  }
  function move(i: number, listen = true) {
    touch()
    seek(i + offset, listen)
  }
  // 方向键和逐音按钮跨过延音格，点谱仍可从任意半拍开始。
  function advance(delta: number) {
    const { startIndex, stopIndex } = player
    const length = stopIndex - startIndex
    if (!length) return
    let i = cursor
    do {
      i = startIndex + ((i - startIndex + delta + length) % length)
    } while (practiceLesson.steps[i].hold && i !== cursor)
    move(i - offset)
  }
  function hand(pos: Position) {
    if (song) {
      // 同一弦位可能出现多次，从当前谱面位置向后寻找，再回到本页开头。
      const matches = (step: Lesson['steps'][number]) => !step.hold && step.notes.some((p) => equal(p, pos))
      const next = visible.steps.findIndex((step, i) => i >= scoreCursor && matches(step))
      const target = next >= 0 ? next : visible.steps.findIndex(matches)
      if (target >= 0) {
        move(target)
        return
      }
    }
    touch()
    player.explore(pos)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        props.blocked ||
        document.querySelector('.section-list,.loop-panel,.bar-picker-panel,[role="dialog"]') ||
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
  const heading = (
    <>
      {' '}
      {chordHeader ? (
        chordHeader(player)
      ) : (
        <div className="deck-title">
          {song && !phone ? (
            <div className="song-heading">
              <button className="song-back" aria-label="返回曲库" onClick={() => props.go('library')}>
                <ChevronLeft /> 曲库
              </button>
              <h1>{lesson.title}</h1>
              {props.shortcut}
              <button
                className="song-info"
                title="曲谱说明"
                aria-label="曲谱说明"
                aria-expanded={showIntro}
                onClick={() => setShowIntro(!showIntro)}
              >
                <Info />
              </button>
            </div>
          ) : (
            <div>
              <h1>{lesson.title}</h1>
              <p>{song?.meta.description ?? lesson.intro}</p>
            </div>
          )}
          <WaitBar compact lesson={practiceLesson} player={player} />
          <Stamp {...props} id={lesson.id} />
          {song && !phone && showIntro && (
            <p className="song-intro">{song.meta.description ?? lesson.intro}</p>
          )}
        </div>
      )}
      {song && hasLayers(song) && (
        <div className="layer-strip">
          <div role="group" aria-label="指弹分层">
            {song.layers.map((layerItem, n) => (
              <button key={layerItem.label} aria-pressed={study.layer === n} onClick={() => selectLayer(n)}>
                <b>{study.done.includes(song.id + '-' + n) ? <Check /> : n + 1}</b>
                {layerItem.label}
              </button>
            ))}
          </div>
          <span>{song.layers[study.layer]?.tip}</span>
        </div>
      )}
      {song && originalCapo > 0 && (
        <section className="capo-guide" aria-label="变调夹">
          <div className="capo-heading">
            <h2>变调夹 · 本谱推荐夹第 {originalCapo} 品</h2>
            <div role="group" aria-label="变调夹练习方式" className="capo-options">
              <ToggleButton
                size="sm"
                variant="ghost"
                className="pill"
                isSelected={usesCapo}
                aria-pressed={usesCapo}
                onChange={() => selectCapo(true)}
              >
                夹第 {originalCapo} 品
              </ToggleButton>
              <ToggleButton
                size="sm"
                variant="ghost"
                className="pill"
                isSelected={!usesCapo}
                aria-pressed={!usesCapo}
                onChange={() => selectCapo(false)}
              >
                不夹练习
              </ToggleButton>
            </div>
          </div>
          <button
            type="button"
            className="text-action capo-help-btn"
            aria-haspopup="dialog"
            onClick={() => setShowCapoHelp(true)}
          >
            <CircleHelp />
            变调夹怎么用
          </button>
          {showCapoHelp && (
            <Modal title="变调夹怎么用" close={() => setShowCapoHelp(false)}>
              <div className="capo-help-body">
                <section className={'capo-help-card' + (usesCapo ? ' active' : '')}>
                  <h3>
                    夹第 {originalCapo} 品{usesCapo && <span>当前</span>}
                  </h3>
                  <ol>
                    <li>先取下夹子，完成标准调弦。</li>
                    <li>
                      从琴头数第 <b>{originalCapo}</b> 格，在格内靠近琴身一侧的金属品丝旁压紧六根弦。
                    </li>
                    <li>
                      <b>把夹子当作 0 品</b>，谱上写 0 就直接拨，写 1 就按琴颈实际第 {originalCapo + 1} 品。
                    </li>
                  </ol>
                </section>
                <section className={'capo-help-card' + (!usesCapo ? ' active' : '')}>
                  <h3>不夹练习{!usesCapo && <span>当前</span>}</h3>
                  <p>
                    取下变调夹，从琴头数品。<b>谱上写 1 就按第 1 品</b>，试听和跟练音高会比原谱低{' '}
                    {originalCapo} 个半音。
                  </p>
                </section>
                <Button
                  variant="primary"
                  fullWidth
                  className="mt-1 h-11 rounded-[12px] text-[14px] font-semibold"
                  onPress={() => setShowCapoHelp(false)}
                >
                  知道了
                </Button>
              </div>
            </Modal>
          )}
        </section>
      )}
    </>
  )
  const navigation = (
    <div className="phrase-navigation">
      {!fullScore && (
        <button className="tool" aria-label="上一句" disabled={firstBar === 0} onClick={() => stepPage(-1)}>
          <ChevronLeft />
        </button>
      )}
      <BarPicker
        startBar={fullScore ? currentBar + 1 : startBar}
        endBar={fullScore ? currentBar + 1 : endBar}
        totalBars={measures.length}
        pageBars={pageBars}
        currentPage={phrase}
        customActive={!!activeRange}
        sections={sections}
        onSelectPage={go}
        onJump={fullScore ? (bar) => seek(measures[bar - 1].start, false) : undefined}
        onSelectRange={selectRange}
      />
      {!fullScore && (
        <button
          className="tool"
          aria-label="下一句"
          disabled={endBar >= measures.length}
          onClick={() => stepPage(1)}
        >
          <ChevronRight />
        </button>
      )}
    </div>
  )
  const sizes = (
    <>
      {' '}
      {tabPageSizes.map((size) => (
        <ToggleButton
          key={size}
          size="sm"
          variant="ghost"
          isSelected={!fullScore && !activeRange && size === prefs.tabPageSize}
          aria-pressed={!fullScore && !activeRange && size === prefs.tabPageSize}
          onChange={() => resizePage(size)}
        >
          {size} 小节
        </ToggleButton>
      ))}
    </>
  )
  function switchScore(full: boolean) {
    setCustomRange(null)
    setFullScore(full)
  }
  return (
    <div className="deck">
      {(!phone || isChord) && heading}
      <Score
        room={
          isChord
            ? undefined
            : {
                info: heading,
                shortcut: props.shortcut,
                listening: (player.mic.active || player.mic.error || player.completed) && (
                  <WaitBar compact lesson={practiceLesson} player={player} />
                ),
                showFull: song ? () => switchScore(true) : undefined,
                segment: song ? () => switchScore(false) : undefined,
                pageSizes: song && (
                  <div>
                    <b>分段长度</b>
                    <div className="phone-choice" role="group" aria-label="每页显示小节数">
                      {sizes}
                    </div>
                  </div>
                ),
                pager: song && (
                  <div className="phone-pager">
                    <div>
                      <button aria-pressed={!fullScore} onClick={() => switchScore(false)}>
                        分段练
                      </button>
                      <button aria-pressed={fullScore} onClick={() => switchScore(true)}>
                        全谱
                      </button>
                    </div>
                    {navigation}
                  </div>
                ),
              }
        }
        firstBar={startBar}
        fullScore={fullScore}
        holdPage={holdPage}
        board={
          <Board
            player={player}
            collapsible
            mode={mode}
            setMode={setMode}
            notes={
              player.preview
                ? [player.preview.pos]
                : peek
                  ? [peek]
                  : step && !step.rest
                    ? (grip?.notes ?? step.notes)
                    : []
            }
            marks={grip?.positions ?? (shape ? shapes[shape].filter((p) => p.fret) : pageMarks)}
            grip={grip}
            chord={shape}
            startNote={step?.startNote}
            onPluck={hand}
            resetPeek={peek ? () => seek(cursor, false) : undefined}
            hold={!player.preview && !peek && (grip?.hold ?? step?.hold)}
            kept={peek || step?.rest ? undefined : (grip?.kept ?? step?.kept)}
            maxFret={maxFret}
            capo={practiceLesson.capo}
            showFrets={grip?.byFret ?? maxFret > 5}
          />
        }
        extra={
          song && (
            <div className="phrase-controls">
              <div className="score-modes">
                <div className="tabs" role="group" aria-label="每页显示小节数">
                  {sizes}
                  <button
                    type="button"
                    aria-pressed={fullScore}
                    title="切换全谱与分段练习（G）"
                    aria-keyshortcuts="G"
                    onClick={() => switchScore(!fullScore)}
                  >
                    全谱
                  </button>
                </div>
              </div>
              {navigation}
              {!fullScore && (
                <ToggleButton
                  size="sm"
                  variant="ghost"
                  className="pill phrase-loop"
                  aria-label={loopLabel}
                  isSelected={isolated}
                  aria-pressed={isolated}
                  onChange={() => focus(!isolated)}
                >
                  <Repeat>
                    <title>{loopLabel}</title>
                  </Repeat>
                  <span>{loopLabel}</span>
                </ToggleButton>
              )}
            </div>
          )
        }
        lesson={visible}
        advance={advance}
        player={{ ...player, cursor: scoreCursor, seek: move }}
        tempo={tempo}
        setTempo={(n) => props.saveTempo(speedKey, n)}
        prefs={prefs}
        setPrefs={setPrefs}
        help={help}
      />

      {isChord && study.chordMode === '分解和弦' && <WaitBar lesson={practiceLesson} player={player} />}
      <div className="study-note">
        {song ? song.meta.source + '　·　' + (song.meta.subtitle ?? 'C 大调入门改编') : lesson.target}　
        {song || isChord
          ? prefs.tabStyle === '入门'
            ? '「–」延音，不用再拨。'
            : '点「怎么看谱」对照时值图例。'
          : '打开循环，慢速练稳再加速。'}
        {!song && '　已循环 ' + player.laps + ' 次'}
      </div>
    </div>
  )
}

export function Fundamentals(props: StudyProps) {
  const { study, change } = props
  const lesson = drills[study.drill] ?? drills[0]
  const groups = [
    ['左手', [0, 1]],
    ['右手', [2, 3]],
    ['节奏', [4]],
    ['双手协调', [5, 6, 7]],
  ] as const
  const phone = usePhone()
  const [choosing, show] = useState(false)
  const choices = (
    <div className="drill-groups">
      {groups.map(([label, ids]) => (
        <div key={label}>
          <strong>{label}</strong>
          {ids.map((n) => (
            <button
              key={n}
              aria-pressed={n === study.drill}
              onClick={(e) => {
                const details = e.currentTarget.closest('details')
                if (details) details.open = false
                show(false)
                window.scrollTo(0, 0)
                change({ drill: n })
              }}
            >
              {drills[n].title}
              {study.done.includes(drills[n].id) && <Check />}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
  return (
    <div className="workshop training">
      {phone ? (
        choosing && (
          <Sheet title="切换基本功" close={() => show(false)}>
            {choices}
          </Sheet>
        )
      ) : (
        <details className="drill-picker">
          <summary>
            基本功练习　/　{groups.find(([, ids]) => ids.some((i) => i === study.drill))?.[0]}　·　切换练习
          </summary>
          {choices}
        </details>
      )}
      <Deck
        {...props}
        shortcut={
          <button aria-label="切换基本功" onClick={() => show(true)}>
            <List />
          </button>
        }
        lesson={lesson}
        key={lesson.id}
      />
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
        player={player}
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
