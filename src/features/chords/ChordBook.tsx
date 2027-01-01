import { createTabView, usePhone, useWideChords } from '../../hooks/usePhone'
import { Sheet } from '../../components/mobile/Sheet'
import { SearchField } from '@heroui/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, BookMarked, Check, ChevronDown, ChevronRight, Star } from 'lucide-react'
import { AppSelect } from '../../components/ui/AppSelect'
import { Tabs } from '../../components/Board'
import { Diagram } from '../../components/ChordDiagram'
import { ChordSounds } from './ChordTools'
import { Deck, Stamp, Transitions } from '../workshop/Workshop'
import { chordModes, type StudyProps } from '../workshop/workshopModel'
import {
  catalog,
  chordNames,
  quickChords,
  roots,
  families,
  nameStyle,
  qualityKeys,
  searchChords,
} from '../../lib/chords'
import { left, type Lesson, type ShapeName } from '../../lib/music'
import { chordLesson, strumLesson } from '../../lib/repertoire'
import { Strumming } from './Strumming'
import type { Player } from '../../hooks/player'

const filters = ['全部', '新手常用', '不用横按', '横按', '我的收藏'] as const
type Filter = (typeof filters)[number]
const defaults = { query: '', filter: '全部' as Filter, root: '', type: 'all' }
const useChordView = createTabView(defaults)
function results({ query, filter, root, type }: typeof defaults, favorites: ShapeName[]) {
  return searchChords(
    query,
    chordNames.filter((n) => {
      const info = catalog[n]
      if (root !== '' && info.rootId !== Number(root)) return false
      if (type !== 'all' && info.type !== type) return false
      if (filter === '新手常用') return info.beginner
      if (filter === '不用横按') return !info.barre
      if (filter === '横按') return info.barre
      if (filter === '我的收藏') return favorites.includes(n)
      return true
    }),
  )
}

function PracticeDetails({
  player,
  lesson,
  study,
  touch,
}: Pick<StudyProps, 'study' | 'touch'> & { player: Player; lesson: Lesson }) {
  const { chord } = study
  const phone = usePhone()
  const [concise, toggle] = useState(false)
  const pattern = study.chordMode === '分解和弦'
  const info = catalog[chord]
  const { tones, omitted, spellings, fingers } = info
  const step = lesson.steps[player.cursor]
  const shown =
    !step.hold &&
    !player.peek &&
    !player.completed &&
    (player.running || player.mic.active || player.cursor > 0)
      ? step.notes[0]
      : undefined
  const active = player.preview?.pos.string ?? shown?.string
  return (
    <section className="card book-panel" aria-label={chord + ' 和弦按法和试听'}>
      {phone && (
        <button className="phone-link" onClick={() => toggle(!concise)}>
          {concise ? chord + ' · 查看按法与试听' : '跟谱练习'}
          <span>
            {concise ? '展开' : '收起按法'}
            <ChevronDown />
          </span>
        </button>
      )}
      {(!phone || !concise) && (
        <>
          <div className="book-shape">
            <h2>
              <strong>{nameStyle(chord)}</strong>
              <span>{info.label}</span>
              <small>
                <span>组成音</span>
                {tones.map((t) => t.text).join(' · ')}
              </small>
              <em>{info.barre ? '需要横按' : '不用横按'}</em>
            </h2>
            <div className="book-diagram">
              <Diagram name={chord} active={active} markStart />
              <div className="book-fingers">
                {fingers.map((f) => (
                  <div
                    key={f.finger}
                    className={
                      active && info.notes.find((n) => n.string === active)?.finger === f.finger
                        ? 'playing'
                        : ''
                    }
                  >
                    <b>{f.finger}</b>
                    <strong>{left[f.finger]}</strong>
                    <span>{f.where}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="book-legend">
              <b>◎ 根音</b>
              <strong className="start-key">▲ 起拨</strong>
              <span>左起 6 弦</span>
              <span>○ 空弦</span>
              <span>× 不拨</span>
              <span>数字是指号</span>
            </p>
            {spellings.length > 1 && (
              <p className="book-alias">
                也写作 {nameStyle(spellings.find((n) => n !== chord)!)}，可以用同一按法。
              </p>
            )}
            {omitted.length > 0 && <p className="book-alias">这个常用按法省略了五音 {omitted[0].text}。</p>}
          </div>
          <ChordSounds
            name={chord}
            player={player}
            touch={touch}
            check={!pattern}
            step={shown}
            hint={pattern ? lesson.intro : undefined}
          />
        </>
      )}
    </section>
  )
}

export function ChordBook(props: StudyProps & { directoryOnly: boolean }) {
  const { study, change, directoryOnly } = props
  const { chord, favorites, done, second, chordMode } = study
  const switching = chordMode === '和弦转换'
  const strumming = chordMode === '扫弦练习'
  const pattern = chordMode === '分解和弦'
  const phone = usePhone()
  const [criteria, setCriteria] = useChordView()
  const { query, filter, root, type } = criteria
  const [picker, expand] = useState(false)
  const open = directoryOnly || picker
  const wide = useWideChords()
  // 桌面侧栏可以边查边练。只有覆盖练习区的目录才需要暂停播放器。
  const sidebar = wide && !phone
  const covered = open && !sidebar
  const grid = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const matches = useMemo(() => results(criteria, favorites), [criteria, favorites])
  const lesson = useMemo(
    () => (strumming ? strumLesson(chord, study.strumPattern) : chordLesson(chord, pattern)),
    [chord, pattern, strumming, study.strumPattern],
  )
  const quick = quickChords.includes(chord) ? quickChords : [chord, ...quickChords]
  const filtered = root !== '' || type !== 'all' || filter !== '全部' || !!query

  function refine(patch: Partial<typeof defaults>) {
    const next = { ...criteria, ...patch }
    setCriteria(next)
    // 搜索只更新候选，点选或回车才更换正在练习的和弦。
    if (grid.current) grid.current.scrollTop = 0
  }
  function pick(name: ShapeName) {
    // 目录负责选起始和弦。若点中目标和弦就交换两者，不会出现相同手形互换。
    change({ chord: name, second: switching && name === second ? chord : second })
    if (!matches.includes(name)) setCriteria(defaults)
    if (directoryOnly) {
      props.go('chordPractice')
    } else if (open) {
      expand(false)
      window.scrollTo(0, 0)
    }
  }
  function selectMode(mode: typeof chordMode) {
    // 单和弦练习中可能刚好选中了上次的目标和弦。
    const other = mode === '和弦转换' && chord === second ? (chord === 'Am' ? 'C' : 'Am') : second
    change({ chordMode: mode, second: other })
    expand(false)
  }
  function toggle(name: ShapeName) {
    const saved = favorites.includes(name)
    const next = saved ? favorites.filter((n) => n !== name) : [...favorites, name]
    change({ favorites: next })
  }
  useEffect(() => {
    const mq = matchMedia('(max-width: 900px)')
    const close = () => {
      if (!phone) expand(false)
    }
    mq.addEventListener('change', close)
    return () => mq.removeEventListener('change', close)
  }, [phone])
  useEffect(() => {
    // 只滚动目录和快捷条，恢复上次练习时不挪动整页，也不打断用户查看六线谱。
    function reveal(node: Element) {
      const selected = node.querySelector(
        '.book-pick[aria-pressed="true"], .quick-choice[aria-pressed="true"]',
      )
      if (!selected || !node.clientWidth) return
      const box = node.getBoundingClientRect(),
        item = selected.getBoundingClientRect()
      if (item.top < box.top || item.bottom > box.bottom) node.scrollTop += item.top - box.top
      if (item.left < box.left || item.right > box.right) node.scrollLeft += item.left - box.left
    }
    const observer = new ResizeObserver((entries) => entries.forEach(({ target }) => reveal(target)))
    for (const node of [grid.current, strip.current]) {
      if (node) observer.observe(node)
    }
    return () => observer.disconnect()
  }, [chord, open, criteria, directoryOnly])

  const directory = (
    <div hidden={!open} id="book-directory" className={'book-directory' + (open ? ' expanded' : '')}>
      <SearchField
        value={query}
        onChange={(value) => refine({ query: value })}
        aria-label="搜索和弦"
        className="w-full"
      >
        <SearchField.Group className="bg-surface border-border h-10 rounded-[11px] border shadow-none">
          <SearchField.SearchIcon className="text-muted" />
          <SearchField.Input
            autoComplete="off"
            spellCheck={false}
            placeholder={phone ? '搜索和弦，如 Am、Fmaj7' : '搜索和弦，如 Am、Fmaj7、Bb'}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter' && matches.length) {
                pick(matches[0])
                e.currentTarget.blur()
              }
              if (e.key === 'Escape' && !query) {
                expand(false)
              }
            }}
          />
          <SearchField.ClearButton aria-label="清除搜索" />
        </SearchField.Group>
      </SearchField>
      <div className="book-tabs" role="group" aria-label="范围">
        {filters.map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => refine({ filter: f })}
            aria-label={f === '我的收藏' ? f + (favorites.length ? ' ' + favorites.length : '') : f}
            title={f}
          >
            {f === '我的收藏' ? (
              <>
                <Star />
                {favorites.length || '收藏'}
              </>
            ) : (
              f
            )}
          </button>
        ))}
      </div>
      <div className="book-filters">
        <AppSelect
          label="按根音筛选"
          value={root}
          onChange={(next) => refine({ root: next })}
          options={[
            { value: '', label: '全部根音' },
            ...roots.map((r, i) => ({ value: String(i), label: r })),
          ]}
        />
        <AppSelect
          label="按和弦类型筛选"
          value={type}
          onChange={(next) => refine({ type: next })}
          options={[
            { value: 'all', label: '全部类型' },
            ...qualityKeys.map((k) => ({ value: k, label: families[k].label + (k ? ' · ' + k : '') })),
          ]}
        />
      </div>
      <div className="book-grid" ref={grid} role="group" aria-label="选择和弦">
        {matches.map((name) => {
          const c = catalog[name]
          const learned = done.some((id) => id === 'chord-' + name || id.startsWith('chord-' + name + '-'))
          const favorite = favorites.includes(name)
          const label = (favorite ? '取消收藏 ' : '收藏 ') + name
          return (
            <div className={'book-tile card' + (chord === name ? ' chosen' : '')} key={name}>
              <button
                className="book-pick"
                aria-label={'查看 ' + name + ' 和弦'}
                aria-pressed={chord === name}
                onClick={() => pick(name)}
              >
                <strong>{nameStyle(name)}</strong>
                <Diagram name={name} markStart={!switching && !strumming} />
                <span>
                  {learned && <Check aria-label="已练习掌握" />}
                  {c.label}
                  {c.barre && <small>横按</small>}
                </span>
              </button>
              <button
                className="book-star"
                aria-label={label}
                aria-pressed={favorite}
                title={label}
                onClick={() => toggle(name)}
              >
                <Star />
              </button>
            </div>
          )
        })}
      </div>
      {!matches.length && (
        <div className="book-empty card" role="status">
          <h2>{filter === '我的收藏' && !favorites.length ? '还没有收藏' : '没有匹配的和弦'}</h2>
          <p>
            {filter === '我的收藏' && !favorites.length
              ? '点图上的星标，收藏常练的和弦。'
              : '换个和弦名，或清除筛选。'}
          </p>
          <button className="mark" onClick={() => refine(defaults)}>
            查看全部和弦
          </button>
        </div>
      )}
    </div>
  )
  // 一级和弦库只负责查找和收藏，点选后才挂载练习播放器，切换练法时底栏不会跳变。
  if (directoryOnly) {
    return (
      <main className="book-page phone-chords">
        <div className="book-top">
          <h1>
            和弦库{' '}
            <small>
              {filtered ? matches.length + ' / ' : ''}
              {chordNames.length}
            </small>
          </h1>
          <button className="text-action" aria-label="进入和弦练习" onClick={() => props.go('chordPractice')}>
            练习 {nameStyle(chord)} <ChevronRight />
          </button>
        </div>
        {directory}
      </main>
    )
  }
  return (
    <div
      className={'book-page' + (sidebar ? ' side-directory' : covered && !phone ? ' browsing' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') expand(false)
      }}
    >
      <section className="book-library" aria-label="和弦目录">
        <div className="book-top">
          <h1>
            <BookMarked />
            和弦库{' '}
            <small>
              {filtered ? matches.length + ' / ' : ''}
              {chordNames.length}
            </small>
          </h1>
          {filtered && open && (
            <button className="text-action" onClick={() => refine(defaults)}>
              重置
            </button>
          )}
          <button
            className="mark book-expand"
            aria-expanded={open}
            aria-controls="book-directory"
            onClick={() => expand(!open)}
          >
            {open ? '收起目录' : '全部和弦'}
            <ChevronDown />
          </button>
        </div>
        <div className="book-quick" role="group" aria-label="常用和弦" ref={strip} hidden={sidebar && open}>
          {quick.map((name) => (
            <button
              className="quick-choice"
              data-quality={catalog[name].label}
              aria-label={nameStyle(name)}
              key={name}
              aria-pressed={name === chord}
              onClick={() => {
                setCriteria(defaults)
                pick(name)
              }}
            >
              {nameStyle(name)}
            </button>
          ))}
        </div>
        {phone
          ? open && (
              <Sheet title="选择和弦" close={() => expand(false)} className="phone-chords">
                {filtered && (
                  <button className="text-action" onClick={() => refine(defaults)}>
                    重置筛选
                  </button>
                )}
                {directory}
              </Sheet>
            )
          : directory}
      </section>
      <div className="book-practice" hidden={!phone && covered}>
        <div className="book-practice-head">
          <h2>和弦练习</h2>
          <Tabs label="和弦练法" items={chordModes} value={chordMode} set={selectMode} />
          {switching ? (
            <button className="mark" onClick={() => pick(second)}>
              <ArrowLeftRight />
              交换顺序
            </button>
          ) : (
            <Stamp study={study} change={change} id={lesson.id} />
          )}
        </div>
        {/* 一次只挂载一个播放器。切换手形、练法时卸载旧实例，回收麦克风并重置谱面。 */}
        {switching ? (
          <Transitions
            {...props}
            blocked={props.blocked || covered}
            key={chord + second + study.beats}
            selectFirst={pick}
          />
        ) : strumming ? (
          <Strumming {...props} blocked={props.blocked || covered} key={lesson.id} lesson={lesson} />
        ) : (
          <Deck
            {...props}
            blocked={props.blocked || covered}
            key={lesson.id}
            lesson={lesson}
            chordHeader={(player) => (
              <PracticeDetails study={study} touch={props.touch} player={player} lesson={lesson} />
            )}
          />
        )}
      </div>
    </div>
  )
}
