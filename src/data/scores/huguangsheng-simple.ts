import type { VocalLyric } from '../../lib/music.ts'
import type { Song } from './types.ts'

// 胡广生弹唱简单版（酷音小伟编配 / 小虎哥制谱，72 小节，4/4 拍，85 BPM，每小节 8 个八分音符格）。
const hgsSimpleBars = [
  // 第 1 页（34 小节）
  'I1', // 1 前奏 Am7
  'I2', // 2 Em7 (020030)
  'I1', // 3 Am7
  'I2', // 4 Em7
  'P:Fmaj7+G', // 5
  'EAm', // 6 Em + Am(q) + rest
  'P:Fmaj7+G', // 7
  'Asus2R', // 8 Asus2 + arp↑Am(q) + rest
  'P:Am+Em', // 9 主歌
  'P:Am+Em', // 10
  'P:Am+Em', // 11
  'P:Fmaj7+G', // 12
  'P:C+G', // 13
  'P:Em+Am', // 14
  'P:Fmaj7+G', // 15
  'A1', // 16 Asus2 + 2:1(q) + rest
  'P:Am+Em', // 17
  'P:Am+Em', // 18
  'P:Am+Em', // 19
  'P:Fmaj7+G', // 20
  'P:C+G', // 21
  'P:Em+Am', // 22
  'P:Fmaj7+G', // 23
  'A1', // 24 Asus2
  'P:Fmaj7+G', // 25 副歌
  'P:Em+Am', // 26
  'P:Fmaj7+G', // 27
  'C1', // 28 C + 1:0(q) + rest
  'P:Fmaj7+G', // 29
  'P:Em+Am', // 30
  'P:Fmaj7+G', // 31
  'A1', // 32 Asus2
  'P:Am+Em', // 33 间奏
  'P:Am+Em', // 34
  // 第 2 页（38 小节）
  'P:Am+Em', // 35
  'P:Fmaj7+G', // 36
  'P:C+Em/B', // 37
  'P:Em+Am', // 38
  'P:Fmaj7+G', // 39
  'A1', // 40 Asus2
  'P:Am+Em', // 41 主歌再现
  'P:Am+Em', // 42
  'P:Am+Em', // 43
  'P:Fmaj7+G', // 44
  'P:C+G', // 45
  'P:Em+Am', // 46
  'P:Fmaj7+G', // 47
  'Am1', // 48 Am + 1:0(q) + rest
  'P:Fmaj7+G', // 49 副歌再现
  'P:Em+Am', // 50
  'P:Fmaj7+G', // 51
  'C1', // 52 C
  'P:Fmaj7+G', // 53
  'P:Em+Am', // 54
  'P:Fmaj7+G', // 55
  'Am1', // 56 Am
  'P:Fmaj7+G', // 57
  'P:Em+Am', // 58
  'P:Fmaj7+G', // 59
  'A1', // 60 Asus2
  'P:Fmaj7+G', // 61
  'P:Em+Am', // 62
  'P:Fmaj7+G', // 63
  'Am1', // 64 Am
  'P:Fmaj7+G', // 65
  'P:Em+Am', // 66
  'P:Fmaj7+G', // 67
  'A1', // 68 Asus2（尾奏前）
  'EndF', // 69 尾奏 Fmaj7
  'EndG', // 70 G
  'P:Em+G', // 71
  'EndC', // 72 C
]

export const hgsSimpleSections: Record<number, string> = {
  0: '前奏',
  8: '主歌',
  24: '副歌',
  32: '间奏',
  40: '主歌再现',
  48: '副歌再现',
  68: '尾奏',
}

// 逐小节人声简谱歌词（0-based bar，at 为八分音符格坐标 0–7.5），保留休止拍与十六分起唱的准确位置。
const atLyrics = (bar: number, ...items: [number, string][]): VocalLyric[] =>
  items.map(([at, text]) => ({ bar, at, text }))

const hgsVerseTail = (offset: number): VocalLyric[] => [
  ...atLyrics(offset, [0, '桥'], [1, '上'], [2, '走'], [3, '的'], [4, '哪'], [5, '一'], [6, '句']),
  ...atLyrics(offset + 1, [0, '我'], [1, '没'], [2, '到'], [3.5, '你'], [4, '别'], [5, '起'], [6, '韵']),
  ...atLyrics(offset + 2, [0, '你'], [1, '就'], [2, '把'], [3, '头'], [4, '转'], [5, '过'], [6, '去']),
  ...atLyrics(offset + 3, [0, '莫'], [1, '给'], [2, '我'], [3, '消'], [4, '息'], [7, '我']),
  ...atLyrics(offset + 4, [0, '欠'], [1, '你'], [2, '啥'], [3.5, '子'], [4, '嘛'], [7.5, '我']),
  ...atLyrics(
    offset + 5,
    [0, '啥'],
    [1, '子'],
    [1.5, '都'],
    [2, '不'],
    [3, '欠'],
    [4, '你'],
    [5, '的'],
    [7, '你'],
  ),
  ...atLyrics(offset + 6, [0, '问'], [1, '我'], [2, '真'], [3, '哩'], [4, '迈'], [6, '真'], [7, '哩']),
]

const hgsChorusBlock = (offset: number): VocalLyric[] => [
  ...atLyrics(offset, [0, '走'], [2, '走'], [4, '停'], [6, '停']),
  ...atLyrics(offset + 1, [0, '不'], [1, '如'], [3, '定'], [4, '定']),
  ...atLyrics(offset + 2, [0, '凄'], [1, '凄'], [2, '切'], [3, '切'], [4, '说'], [5, '句'], [6, '谢']),
  ...atLyrics(offset + 3, [0, '谢']),
]

const hgsWaitBlock = (offset: number): VocalLyric[] => [
  ...atLyrics(offset, [0, '等'], [4, '等']),
  ...atLyrics(offset + 1, [0, '不'], [1, '必'], [3, '等'], [4, '等']),
  ...atLyrics(offset + 2, [0, '等'], [4, '等'], [6, '别'], [7, '等']),
  ...atLyrics(offset + 3, [1, '等']),
]

export const hgsSimpleLyrics: VocalLyric[] = [
  // 第 9–16 小节（主歌第一段）
  ...atLyrics(8, [0, '一'], [1, '个'], [2, '乌'], [3, '的'], [4, '黑'], [5, '团'], [6, '团']),
  ...atLyrics(9, [0, '高'], [1, '高'], [2, '哩'], [4, '哑'], [5, '哑'], [6, '哩']),
  ...atLyrics(10, [0, '两'], [1, '个'], [2, '魂'], [3, '喘'], [4, '着'], [5, '粗'], [6, '气']),
  ...atLyrics(11, [0, '烟'], [1, '尘'], [3, '四'], [4, '起'], [7.5, '你']),
  ...atLyrics(12, [0, '认'], [0.5, '得'], [3, '我'], [4, '吗'], [7, '跟'], [7.5, '我']),
  ...atLyrics(13, [0, '说'], [1, '那'], [2, '么'], [3, '多'], [4, '句'], [7, '你']),
  ...atLyrics(14, [0, '要'], [1, '哩'], [3, '尊'], [4, '严'], [6, '我'], [7, '熟']),
  ...atLyrics(15, [1, '悉']),
  // 第 17–32 小节（主歌后半 + 副歌 + 等等）
  ...hgsVerseTail(16),
  ...hgsChorusBlock(24),
  ...hgsWaitBlock(28),
  // 第 41–61 小节（主歌再现 + 副歌再现 + 两次等等 + 啊）
  ...hgsVerseTail(40),
  ...hgsChorusBlock(48),
  ...hgsWaitBlock(52),
  ...hgsWaitBlock(56),
  ...atLyrics(60, [0, '啊…']),
  // 第 68–72 小节（尾奏）
  ...atLyrics(67, [6, '下'], [7, '个']),
  ...atLyrics(68, [0, '清'], [1, '明'], [6, '我'], [7, '去']),
  ...atLyrics(69, [0, '音'], [1, '书'], [2, '祭'], [3, '你']),
  ...atLyrics(70, [0, '还'], [1, '听'], [7, '还']),
  ...atLyrics(71, [0, '静']),
]

export const huguangshengSimpleSong: Song = {
  id: 'huguangsheng-simple',
  name: '胡广生（弹唱版）',
  detail: '弹唱伴奏 · 简单版',
  focus: '全部在 0–3 品开放把位、零横按；原调 D / 选调 C（Capo 2 为原调，谱面推荐男 5–7 / 女 0–2 品）。',
  source: '任素汐《胡广生》 · 酷音小伟编配 / 小虎哥制谱【简单版】（含逐拍歌词）',
  subtitle: '4/4 拍 · 85 BPM · 0–3 品开放把位 · 72 小节',
  bpm: 85,
  capo: 2,
  division: 2,
  beatsPerBar: 4,
  defaultLayer: 2,
  simpleTab: true,
  layerLabels: ['正拍换和弦', '根音＋分解', '完整弹唱谱'],
  layerTips: [
    '每次换和弦只下扫一下，先把 Am / Em / Fmaj7 / G / C / Asus2 转换练顺。',
    '保留低音根音与中间音，先抓稳 4/4 的两拍一换和声律动。',
    '忠实简单版分解伴奏；Em7 采用 020030 指法，Em/B 为 x22000，休止符处不拨弦。',
  ],
  bars: hgsSimpleBars,
  bass: [],
  vocalLyrics: hgsSimpleLyrics,
  sections: hgsSimpleSections,
}
