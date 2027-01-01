import { createTabView, usePhone } from '../../hooks/usePhone'
import { Sheet } from '../../components/mobile/Sheet'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ListMusic,
  Play,
  Search,
  SlidersHorizontal,
  Square,
  Star,
  X,
} from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useMix } from '../../components/MixContext'
import { usePlayer } from '../../hooks/player'
import { readPracticePoint } from '../../hooks/usePracticePoint'
import { arrange, type ScoreDoc } from '../../lib/repertoire'
import { measureRanges } from '../../lib/tablature'
import { Deck } from '../workshop/Workshop'
import type { Study, StudyProps } from '../workshop/workshopModel'
import {
  byId,
  catalogue,
  collections,
  defaultView,
  pageSize,
  selectSongs,
  type Entry,
  type LibraryView,
} from './catalogue'
import lakeside from './lakeside.svg'

const useLibraryView = createTabView(defaultView)

function layerOf(item: Entry, study: Study) {
  const { song, index } = item
  const layer = index === study.song ? study.layer : study.songLayers[song.id]
  return song.layers[layer] ? layer : (song.playback.defaultLayer ?? 0)
}

function Favorite({ song, study, change }: Pick<StudyProps, 'study' | 'change'> & { song: ScoreDoc }) {
  const saved = study.savedSongs
  const active = saved.includes(song.id)
  return (
    <button
      className="star-song"
      aria-label={(active ? '取消收藏 ' : '收藏 ') + song.meta.title}
      aria-pressed={active}
      onClick={() =>
        change({ savedSongs: active ? saved.filter((id) => id !== song.id) : [...saved, song.id] })
      }
    >
      <Star />
    </button>
  )
}

function SongDesk({ item, ...props }: StudyProps & { item: Entry }) {
  const phone = usePhone()
  const layer = layerOf(item, props.study)
  const lesson = useMemo(() => arrange(item.song, layer), [item, layer])
  return (
    <main className="study-layout song-desk">
      {!phone && (
        <div className="lesson-line">
          <button onClick={() => props.go('library')}>
            <ChevronLeft />
            返回曲库
          </button>
          <Favorite {...props} song={item.song} />
        </div>
      )}
      <Deck
        shortcut={<Favorite {...props} song={item.song} />}
        key={item.song.id}
        {...props}
        lesson={lesson}
        song={item.song}
      />
    </main>
  )
}

// 试听只排开头两小节，复用跟练的拨弦、扫弦和节拍时钟。不给播放器记忆键，避免改写练习位置。
function Audition({
  item,
  study,
  prefs,
  report,
  finish,
}: Pick<StudyProps, 'study' | 'prefs' | 'report'> & { item: Entry; finish: () => void }) {
  const { song } = item
  const layer = layerOf(item, study)
  const withoutCapo = study.practiceWithoutCapo.includes(song.id)
  const lesson = useMemo(() => {
    const part = song.layers[layer]
    const sample = arrange({ ...song, layers: [{ ...part, measures: part.measures.slice(0, 2) }] }, 0)
    return withoutCapo ? { ...sample, capo: undefined } : sample
  }, [song, layer, withoutCapo])
  const player = usePlayer(
    lesson,
    lesson.tempo,
    { ...prefs, click: false, lead: false, loop: false },
    (text) => {
      report(text)
      finish()
    },
  )
  const begin = useEffectEvent(player.demo)
  const end = useEffectEvent(finish)
  const started = useRef(false)
  useEffect(() => {
    begin()
  }, [])
  useEffect(() => {
    if (player.running) started.current = true
    else if (started.current) end()
  }, [player.running])
  return null
}

function Resume({
  item,
  study,
  tempos,
  start,
}: Pick<StudyProps, 'study' | 'tempos'> & { item: Entry; start: (entry: Entry) => void }) {
  const { song, name, artist, version } = item
  const layer = layerOf(item, study)
  const measures = useMemo(() => measureRanges(arrange(song, layer)), [song, layer])
  const [bar, setBar] = useState<number>()
  useEffect(() => {
    // 返回时等播放器卸载并写完最后的游标，再按真实小节边界换算，兼容变拍和局部循环。
    const id = requestAnimationFrame(() => {
      const point = readPracticePoint('song:' + song.id, measures)
      setBar(measures.findIndex((m) => point.cursor < m.end) + 1)
    })
    return () => cancelAnimationFrame(id)
  }, [song, measures])
  return (
    <section className="song-resume" aria-label="上次练习">
      <img src={lakeside} alt="" />
      <div>
        <h2>
          {name}
          <small>{artist}</small>
        </h2>
        <p>
          {version}
          {song.layers.length > 1 && <span> · {song.layers[layer].label}</span>} · 第 {bar ?? '–'} /{' '}
          {measures.length} 小节 · {tempos[song.id] ?? song.playback.bpm} BPM
        </p>
      </div>
      <button className="primary" onClick={() => start(item)}>
        继续练习
        <ArrowRight />
      </button>
    </section>
  )
}

function FilterSelect({
  value,
  options,
  label,
  onChange,
}: {
  value: string
  options: string[]
  label: string
  onChange: (next: string) => void
}) {
  return (
    <label className="song-select">
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
      <ChevronDown />
    </label>
  )
}

type UpdateView = (patch: Partial<LibraryView>) => void
function Filters({ view, update }: { view: LibraryView; update: UpdateView }) {
  const phone = usePhone()
  const [expanded, setExpanded] = useState(false)
  const active = [
    view.style !== defaultView.style && view.style,
    view.difficulty !== defaultView.difficulty && view.difficulty,
    view.noCapo && '免变调夹',
    view.newest && view.collection !== '最近练习' && '最近添加',
  ].filter(Boolean)
  const reset = () => update({ ...defaultView, query: view.query, collection: view.collection })
  const filters = (
    <div className="library-filters" id="library-filters" data-expanded={expanded}>
      <FilterSelect
        label="选择弹法"
        options={['全部弹法', '指弹', '弹唱', '可练单音']}
        value={view.style}
        onChange={(style) => update({ style })}
      />
      <FilterSelect
        label="选择难度"
        options={['全部难度', '入门', '初级', '中级', '进阶']}
        value={view.difficulty}
        onChange={(difficulty) => update({ difficulty })}
      />
      <label>
        <input type="checkbox" checked={view.noCapo} onChange={(e) => update({ noCapo: e.target.checked })} />
        免变调夹
      </label>
      {view.collection !== '最近练习' && (
        <FilterSelect
          label="曲目排序"
          options={['默认顺序', '最近添加']}
          value={view.newest ? '最近添加' : '默认顺序'}
          onChange={(sort) => update({ newest: sort === '最近添加' })}
        />
      )}
    </div>
  )
  return (
    <div className="catalogue-tools">
      <div className="text-tabs">
        {collections.map((t) => (
          <button key={t} aria-pressed={view.collection === t} onClick={() => update({ collection: t })}>
            {t}
          </button>
        ))}
      </div>
      <button
        className="filter-toggle"
        aria-expanded={expanded}
        aria-controls="library-filters"
        onClick={() => setExpanded(!expanded)}
      >
        <SlidersHorizontal />
        筛选{active.length ? ' ' + active.length : ''}
      </button>
      {phone
        ? expanded && (
            <Sheet title="筛选曲谱" close={() => setExpanded(false)}>
              {filters}
              <div className="phone-actions">
                <button onClick={reset}>重置</button>
                <button onClick={() => setExpanded(false)}>查看结果</button>
              </div>
            </Sheet>
          )
        : filters}
      {!!active.length && (
        <button className="filter-reset" onClick={reset} aria-label="清除筛选">
          <span>{active.join(' · ')}</span>
          <X />
          清除
        </button>
      )}
    </div>
  )
}

function SongGroup({
  items,
  start,
  preview,
  listen,
  ...props
}: Pick<StudyProps, 'study' | 'change'> & {
  items: Entry[]
  start: (e: Entry) => void
  preview?: Entry
  listen: (e: Entry) => void
}) {
  const phone = usePhone()
  const [first] = items
  const single = items.length === 1
  const title = (
    <>
      <b>{first.name}</b>
      <small>{first.artist}</small>
    </>
  )
  return (
    <div className="song-row" role="group" aria-label={first.name}>
      {phone ? null : single ? (
        <button className="song-title" onClick={() => start(first)} aria-label={'练习 ' + first.name}>
          {title}
        </button>
      ) : (
        <div className="song-title">{title}</div>
      )}
      <div className="song-versions">
        {items.map((item) => {
          const { song, version, capo, difficulty } = item
          const count = song.layers.filter((_, layer) =>
            props.study.done.includes(song.id + '-' + layer),
          ).length
          const playing = preview === item
          const bpm = song.playback.bpm
          const length = song.layers[0].measures.length
          const status = count ? (song.layers.length > 1 ? '已掌握 ' + count + ' 层' : '已掌握') : ''
          const label = first.name + ' ' + version
          return (
            <div key={song.id} className="song-version" data-audition={playing}>
              <button
                className="song-option"
                data-song={song.id}
                aria-label={[
                  '打开',
                  label,
                  difficulty,
                  bpm + ' BPM',
                  capo ? '变调夹第 ' + capo + ' 品' : '免变调夹',
                  length + ' 小节',
                  status,
                ].join(' ')}
                onClick={() => start(item)}
              >
                {phone ? (
                  <>
                    <span className="phone-song-name">{title}</span>
                    <span className="phone-song-meta">
                      {version} · {difficulty} · {bpm} BPM{capo ? ' · 夹 ' + capo + ' 品' : ''}
                      {status && ' · ' + status}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="song-kind">
                      <b>{version}</b>
                      {status && <small>{status}</small>}
                    </span>
                    <span className="song-level">{difficulty}</span>
                    <span className="song-speed">
                      {bpm} BPM
                      <span className="mobile-capo"> · {capo ? '夹 ' + capo + ' 品' : '不用夹'}</span>
                    </span>
                    <span className="song-capo">{capo ? '第 ' + capo + ' 品' : '不用'}</span>
                    <span className="song-length">{length} 小节</span>
                    <ChevronRight />
                  </>
                )}
              </button>
              <button
                className="song-preview"
                aria-label={(playing ? '停止试听 ' : '试听 ') + label}
                title={playing ? '停止试听' : '试听前两小节'}
                aria-pressed={playing}
                onClick={() => listen(item)}
              >
                {playing ? <Square fill="currentColor" /> : <Play />}
              </button>
              <Favorite {...props} song={song} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function Library({ playing, ...props }: StudyProps & { playing: boolean }) {
  const { study, go, change, blocked } = props
  const { mix } = useMix()
  const [view, setView] = useLibraryView()
  const [preview, setPreview] = useState<Entry>()
  const origin = useRef<{ id: string; top: number; y: number } | null>(null)
  const tools = useRef<HTMLDivElement>(null)
  const groups = useMemo(
    () => selectSongs(view, study.recentSongs, study.savedSongs),
    [view, study.recentSongs, study.savedSongs],
  )
  const page = Math.min(view.page, Math.max(0, Math.ceil(groups.length / pageSize) - 1))
  const visible = groups.slice(page * pageSize, (page + 1) * pageSize)
  const recent = study.recentSongs.map((id) => byId.get(id)).find(Boolean)
  const browsing =
    view.collection === '全部曲目' &&
    !view.query.trim() &&
    !view.noCapo &&
    view.style === defaultView.style &&
    view.difficulty === defaultView.difficulty

  useEffect(() => {
    if (playing || !origin.current) return
    // 路由会先回到页首。用谱本作锚点，首次出现续练栏时也能把刚才那行放回原处。
    const frame = requestAnimationFrame(() => {
      const last = origin.current
      if (!last) return
      origin.current = null
      const row = document.querySelector<HTMLButtonElement>('[data-song="' + last.id + '"]')
      window.scrollTo(
        0,
        row && last.y > 0 ? window.scrollY + row.getBoundingClientRect().top - last.top : last.y,
      )
      // 返回后若已经开始输入搜索，保留用户刚设置的焦点和手机键盘。
      if (document.activeElement === document.body) row?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [playing])

  function update(patch: Partial<LibraryView>) {
    setPreview(undefined)
    setView({ ...view, page: 0, ...patch })
    if (tools.current && tools.current.getBoundingClientRect().top < 0)
      tools.current.scrollIntoView({ block: 'start' })
  }
  function listen(item: Entry) {
    if (item === preview) return setPreview(undefined)
    if (!props.prefs.volume || !mix.guitarVolume) {
      props.report('吉他或总音量为零，请在设置中调高音量。')
      return
    }
    setPreview(item)
  }
  function start(item: Entry) {
    const { song, index } = item
    const row = document.querySelector('[data-song="' + song.id + '"]')
    origin.current = { id: song.id, y: window.scrollY, top: row?.getBoundingClientRect().top ?? 0 }
    setPreview(undefined)
    change({
      song: index,
      layer: layerOf(item, study),
      recentSongs: [song.id, ...study.recentSongs.filter((id) => id !== song.id)].slice(0, 32),
    })
    go('song')
  }
  // 切到调音、设置或移除收藏时立即销毁试听，返回时不自动响起。
  if (preview && (blocked || playing || !visible.some((group) => group.includes(preview))))
    setPreview(undefined)
  if (playing) return <SongDesk {...props} item={catalogue[study.song] ?? catalogue[0]} />
  const count = groups.reduce((sum, g) => sum + g.length, 0)
  return (
    <main className="catalogue">
      <div className="catalogue-head">
        <h1>练习曲库</h1>
        <span role="status">
          {groups.length} 首 · {count} 份谱
        </span>
        <label className="catalogue-search">
          <Search />
          <input
            type="search"
            aria-label="搜索曲目"
            placeholder="搜曲名、歌手或弹法"
            value={view.query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </label>
        <button className="text-action" onClick={() => go('clips')}>
          <ListMusic />
          我的片段
        </button>
      </div>
      {browsing && recent && <Resume key={recent.song.id} {...props} item={recent} start={start} />}
      <div ref={tools} className="song-tools">
        <Filters view={view} update={update} />
      </div>
      <div className="song-table">
        {!!groups.length && (
          <div className="song-columns" aria-hidden="true">
            <span>曲名 / 歌手</span>
            <div>
              <span>版本</span>
              <span>难度</span>
              <span>谱面速度</span>
              <span>变调夹</span>
              <span>长度</span>
              <span />
            </div>
            <span>试听</span>
            <span>收藏</span>
          </div>
        )}
        {visible.map((items) => (
          <SongGroup
            key={items[0].song.id}
            {...props}
            items={items}
            preview={preview}
            listen={listen}
            start={start}
          />
        ))}
        {!groups.length && (
          <p role="status">
            {view.collection === '收藏' && !study.savedSongs.length
              ? '点曲谱右侧的星标，收藏常练的版本。'
              : view.collection === '最近练习' && !recent
                ? '还没有练过的曲目。'
                : '没有符合条件的曲谱。'}
            <button className="text-action" onClick={() => update(defaultView)}>
              查看全部曲目
            </button>
          </p>
        )}
      </div>
      {groups.length > pageSize && (
        <div className="song-pages">
          <button disabled={page === 0} onClick={() => update({ page: page - 1 })}>
            <ChevronLeft />
            上一页
          </button>
          {page + 1} / {Math.ceil(groups.length / pageSize)}
          <button
            disabled={(page + 1) * pageSize >= groups.length}
            onClick={() => update({ page: page + 1 })}
          >
            下一页
            <ChevronRight />
          </button>
        </div>
      )}
      {preview && (
        <Audition key={preview.song.id} {...props} item={preview} finish={() => setPreview(undefined)} />
      )}
    </main>
  )
}
