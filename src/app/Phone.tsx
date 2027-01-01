import { lastKey } from '../hooks/usePhone'
import {
  AudioLines,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Guitar,
  Hand,
  Library,
  Timer,
  Music2,
  Play,
  Settings,
  Shapes,
  SlidersHorizontal,
  SquareLibrary,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Brand } from '../components/Art'
import { lessons } from '../lib/music'
import { drills } from '../lib/repertoire'
import type { Page } from './routes'
import { usePracticeStore } from './store'
import { fmt } from './storage'

const tabs = [
  ['home', '练习', Guitar],
  ['library', '曲库', Library],
  ['chords', '和弦', Shapes],
  ['tools', '工具', SlidersHorizontal],
] as const
const practice = [
  ['route', '课程目录', BookOpen],
  ['training', '基本功', Hand],
  ['solfege', '唱名练习', Music2],
  ['explore', '指板探索', Guitar],
] as const
const tools = [
  ['tune', '调音器', AudioLines],
  ['metronome', '节拍器', Timer],
  ['guide', '乐理手册', SquareLibrary],
  ['explore', '指板探索', Guitar],
] as const
type Props = {
  go: (p: Page) => void
  open: (name: 'tune' | 'route' | 'settings') => void
  clock: ReactNode
  page: Page
}
export function PhoneNav({ page, go, open, clock }: Props) {
  const tab =
    page === 'clips'
      ? 'library'
      : page === 'metronome' || page === 'guide'
        ? 'tools'
        : page === 'solfege' || page === 'explore'
          ? 'home'
          : page
  const sub = page !== tab
  const back = sub || page === 'chords'
  return (
    <>
      <header className="phone-head">
        {back ? (
          <button aria-label="返回上级" onClick={() => go(sub ? tab : 'home')}>
            <ChevronLeft />
            {tabs.find(([key]) => key === (sub ? tab : 'home'))?.[1]}
          </button>
        ) : (
          <strong>
            <Brand />
            慢慢弹
          </strong>
        )}
        {clock}
        <button aria-label="练习设置" onClick={() => open('settings')}>
          <Settings />
        </button>
      </header>
      <nav className="phone-tabs" aria-label="主导航">
        {tabs.map(([id, label, Icon]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </>
  )
}

export function PhoneHome({ page, open, go }: Props) {
  const { index, done, study, clips, clipIndex } = usePracticeStore((s) => s.saved)
  const [recent] = useState(() => {
    try {
      return localStorage.getItem(lastKey) ?? (study.recentSongs.length ? 'song' : 'practice')
    } catch {
      return 'practice'
    }
  })
  const [song, setSong] = useState('')
  const home = page === 'home'
  // 首次打开首页不加载整套曲谱。仅在用户上次练过曲库时读取对应标题。
  useEffect(() => {
    if (!home || recent !== 'song') return
    let live = true
    void import('../features/library/catalogue')
      .then(({ catalogue }) => {
        if (live) setSong(catalogue[study.song]?.song.meta.title ?? '')
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [home, recent, study.song])
  const resume =
    recent === 'song'
      ? (['song', '曲库', song || '上次练习的曲谱'] as const)
      : recent === 'training'
        ? (['training', '基本功', drills[study.drill]?.title] as const)
        : recent === 'chords'
          ? (['chords', '和弦', study.chord + ' · ' + study.chordMode] as const)
          : recent === 'solfege'
            ? (['solfege', '听唱', '唱名练习'] as const)
            : recent === 'clips' && clips[clipIndex]
              ? (['clips', '我的片段', clips[clipIndex].title] as const)
              : (['practice', '第 ' + fmt(index + 1) + ' 课', lessons[index].title] as const)
  return (
    <main className="phone-home">
      <h1>{home ? '练习' : '工具'}</h1>
      {home && (
        <button className="phone-resume" onClick={() => go(resume[0])}>
          <span>{resume[1]}</span>
          <strong>{resume[2]}</strong>
          <b>
            <Play fill="currentColor" />
            {recent === 'practice' && !done.length && index === 0 ? '开始练习' : '继续练习'}
          </b>
        </button>
      )}
      <div className="phone-links">
        {(home ? practice : tools).map(([id, name, Icon]) => (
          <button
            key={id}
            aria-label={id === 'tune' ? '快速调音' : name}
            onClick={() => (id === 'route' || id === 'tune' ? open(id) : go(id))}
          >
            <Icon />
            {name}
            <small>
              {id === 'route'
                ? done.length + ' / ' + lessons.length + ' 已学会'
                : id === 'training'
                  ? drills[study.drill]?.title
                  : ''}
            </small>
            <ChevronRight />
          </button>
        ))}
      </div>
    </main>
  )
}
