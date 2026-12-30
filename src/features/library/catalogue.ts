import { songs, type ScoreDoc } from '../../data/scores/index.ts'

export const collections = ['全部曲目', '最近练习', '收藏'] as const
export const defaultView = {
  collection: '全部曲目' as (typeof collections)[number],
  query: '',
  style: '全部弹法',
  difficulty: '全部难度',
  noCapo: false,
  newest: false,
  page: 0,
}
export type LibraryView = typeof defaultView
export const pageSize = 20
const difficultyNames = ['未分级', '入门', '初级', '中级', '进阶', '进阶']

function entry(song: ScoreDoc, index: number) {
  const { meta, playback, layers } = song
  const tags = meta.tags ?? []
  const labels = layers.map((l) => l.label)
  const name = meta.title.replace(/（[^（）]+）$/, '')
  const artist = meta.artist || meta.summary.split(' · ')[0]
  const style = tags.includes('弹唱') || labels.some((label) => label.includes('弹唱')) ? '弹唱' : '指弹'
  const version = tags.includes('新手')
    ? '新手指弹'
    : tags.includes('原谱')
      ? '指弹原谱'
      : layers.length > 1 && style === '指弹'
        ? '分层指弹'
        : style
  const difficulty = difficultyNames[meta.difficulty ?? 0]
  const capo = playback.capo ?? 0
  const strum = layers.some((layer) =>
    layer.measures.some((m) => m.events.some((e) => e.stroke || e.technique === 'strum')),
  )
  const single = labels.some((l) => l.includes('单音'))
  const words = [
    meta.title,
    name,
    artist,
    meta.summary,
    ...tags,
    ...labels,
    strum ? '扫弦' : '',
    version,
    difficulty,
    difficulty === '入门' ? '新手' : '',
    playback.bpm + ' BPM',
    capo ? '变调夹 ' + capo + ' 品 Capo ' + capo : '免变调夹 不用夹',
  ]
    .join(' ')
    .toLowerCase()
  return { song, index, name, artist, style, version, difficulty, single, capo, words }
}

// 保留注册表中的下标，以便排序、过滤后仍能打开原来那份谱和它的练习记录。
export const catalogue = songs.map(entry)
export type Entry = (typeof catalogue)[number]
export const byId = new Map(catalogue.map((e) => [e.song.id, e]))

export function selectSongs(view: LibraryView, recent: string[], saved: string[]) {
  const terms = view.query.trim().toLowerCase().split(/\s+/)
  const entries =
    view.collection === '最近练习'
      ? recent.flatMap((id) => byId.get(id) ?? [])
      : view.newest
        ? [...catalogue].reverse()
        : catalogue
  const groups = new Map<string, Entry[]>()
  for (const item of entries) {
    if (view.collection === '收藏' && !saved.includes(item.song.id)) continue
    if (view.noCapo && item.capo) continue
    if (view.difficulty !== '全部难度' && item.difficulty !== view.difficulty) continue
    if (view.style === '可练单音' ? !item.single : view.style !== '全部弹法' && item.style !== view.style)
      continue
    if (!terms.every((term) => item.words.includes(term))) continue
    // 先按版本筛选，再合并同名同歌手的谱，收藏或搜到一个版本不会带出其他版本。
    const key = item.name + ' / ' + item.artist
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups.values()]
}
