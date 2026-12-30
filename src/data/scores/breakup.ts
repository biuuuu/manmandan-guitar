import type { Song } from './types.ts'

// 不分手的恋爱（C调入门版，高音教编配，59 小节，2/4 拍，85 BPM，不含歌词）。
// 每项表示一小节（8 个十六分音符）：
//   pick:<chord>      前奏/尾奏分解和弦（G69 使用 300000）
//   pickC             第 8 小节 C 和弦带 2 弦 3 品过渡音
//   S:<chord>         标准扫弦 ↓(4) ↓(2) ↓(1) ↑(1)
//   H:<c1>+<c2>       半小节换和弦 ↓(2) ↓(1) ↑(1) ×2
//   R:<chord>         全小节琶音扫弦（长音 8）
//   B:E               第 40 小节 E 和弦过门 ↓(1) ↑(1) ↓(2) ↓(2) ↓(1) ↑(1)
//   hold:Am / tie:Am  第 57–58 小节 Am 长音延续
const breakupBars = [
  // 第 1 页（34 小节）
  'pick:Am',
  'pick:Em',
  'pick:Fmaj7+G69',
  'pick:C',
  'pick:Am',
  'pick:Em',
  'pick:Fmaj7+G69',
  'pickC',
  'S:Am',
  'S:Em',
  'H:Fmaj7+G',
  'S:C',
  'S:Am',
  'S:Em',
  'R:Fmaj7',
  'R:E',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:G',
  // 第 2 页（25 小节）
  'S:Em',
  'S:Am',
  'S:Fmaj7',
  'S:F',
  'S:E',
  'B:E',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:C',
  'S:Am',
  'S:Em',
  'S:Fmaj7',
  'S:E',
  'hold:Am',
  'tie:Am',
  'pick:Am',
]

const breakupSections: Record<number, string> = {
  0: '前奏',
  8: '扫弦起',
  16: '主歌',
  38: '过渡',
  40: '副歌',
  56: '尾奏',
}

export const breakupSong: Song = {
  id: 'breakup',
  name: '不分手的恋爱',
  detail: '弹唱伴奏 · 2/4 · Capo 2',
  focus: '原调 D / 选调 C（男生 Capo 2，女生 Capo 5）。先练顺 Am-Em-Fmaj7-C-G-E-F 转换，再跟上十六分扫弦。',
  source: '汪苏泷《不分手的恋爱》 · 高音教 C 调入门版（不含歌词）',
  subtitle: '2/4 拍 · 85 BPM · 男生 Capo 2 / 女生 Capo 5 · 59 小节',
  bpm: 85,
  capo: 2,
  division: 4,
  beatsPerBar: 2,
  defaultLayer: 2,
  strumTab: true,
  layerLabels: ['正拍换和弦', '简化扫弦', '完整弹唱谱'],
  layerTips: [
    '每次换和弦只下扫一下，专心把左手手形按稳。',
    '去掉十六分切分，先用均匀的四分、八分扫弦稳住 2/4 律动。',
    '忠实原谱：↑ 为下扫（粗→细），↓ 为上扫（细→粗），⇪ 为琶音扫弦；G69 按法为 300000。',
  ],
  bars: breakupBars,
  bass: [],
  sections: breakupSections,
}
