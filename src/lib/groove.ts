export const grooves = [
  '民谣木箱鼓',
  '流行鼓组',
  '轻柔沙锤',
  '拍手响指',
  '抒情慢鼓',
  '轻摇滚',
  'Bossa Nova',
  '华尔兹',
  '6/8 抒情',
] as const

export type Groove = (typeof grooves)[number]
export type Mix = { enabled: boolean; style: Groove; backingVolume: number; guitarVolume: number }
export const defaultMix: Mix = { enabled: true, style: '民谣木箱鼓', backingVolume: 65, guitarVolume: 100 }
export const grooveHints: Record<Groove, string> = {
  民谣木箱鼓: '木箱鼓搭配轻柔沙锤，适合分解和弦与弹唱。',
  流行鼓组: '底鼓和军鼓交替，踩镲保持均匀的律动。',
  轻柔沙锤: '只留轻重相间的沙锤，给指弹旋律留出空间。',
  拍手响指: '响指带拍，拍手突出反拍。',
  抒情慢鼓: '稀疏的底鼓和边击，适合慢歌。',
  轻摇滚: '有力的军鼓配合开镲，适合扫弦。',
  'Bossa Nova': '错落的边击和邦戈鼓，适合练切分。',
  华尔兹: '低音落在第一拍，后面轻敲鼓边。适合 3/4 拍。',
  '6/8 抒情': '每个大拍分三下，适合 6/8 拍。',
}
export type Drum =
  'box' | 'slap' | 'shake' | 'swish' | 'kick' | 'snare' | 'hat' | 'open' | 'rim' | 'clap' | 'snap' | 'bongo'
type Hit = { drum: Drum; level: number }

// 每大拍 12 格，能精确放下二、三、四等分。谱面自己的时值、拍号和小节边界始终优先。
export const ticksPerBeat = 12
export function makeGroove(style: Groove, beats: number, compound: boolean) {
  const pattern = Array.from({ length: beats * ticksPerBeat }, (): Hit[] => [])
  for (let i = 0; i < beats; i++) {
    const first = i === 0
    const last = i === beats - 1
    const back = beats === 3 ? i > 0 : i % 2 === 1
    const off = compound ? 8 : 6
    const late = compound ? 8 : 9
    const hit = (drum: Drum, slot: number, level: number) => {
      pattern[i * ticksPerBeat + slot].push({ drum, level })
    }
    const pulse = (drum: 'hat' | 'shake', level: number) => {
      hit(drum, 0, level * (first ? 1 : 0.79))
      if (compound) hit(drum === 'shake' ? 'swish' : 'hat', 4, level * 0.41)
      hit(drum === 'shake' ? 'swish' : 'hat', off, level * 0.66)
    }
    switch (style) {
      case '民谣木箱鼓':
        hit(back ? 'slap' : 'box', 0, first ? 0.78 : back ? 0.59 : 0.65)
        pulse('shake', 0.31)
        if (beats === 4 && i === 2) hit('box', off, 0.32)
        break
      case '流行鼓组':
        hit(back ? 'snare' : 'kick', 0, back ? 0.58 : 0.75)
        if (i === 1 && beats === 4) hit('kick', off, 0.42)
        pulse('hat', 0.32)
        break
      case '轻柔沙锤':
        pulse('shake', back ? 0.68 : 0.79)
        if (!compound && last) hit('swish', 9, 0.24)
        break
      case '拍手响指':
        hit('snap', 0, first ? 0.91 : 0.74)
        if (back) hit('clap', 0, 0.6)
        if (last) hit('snap', off, 0.48)
        break
      case '抒情慢鼓':
        if (first) hit('kick', 0, 0.67)
        if (i === Math.floor(beats / 2)) hit('rim', 0, 0.57)
        hit('hat', 0, 0.22)
        if (last) hit('shake', off, 0.23)
        break
      case '轻摇滚':
        hit(back ? 'snare' : 'kick', 0, 0.8)
        if (!back) hit('kick', off, 0.54)
        hit('hat', 0, 0.33)
        hit(last ? 'open' : 'hat', off, last ? 0.45 : 0.39)
        if (last && !compound) hit('snare', 9, 0.24)
        break
      case 'Bossa Nova':
        hit('hat', off, 0.29)
        if (!back) hit('kick', 0, 0.62)
        if (back) hit('kick', late, 0.39)
        if (first || last) hit('rim', 0, 0.56)
        if (!last) hit('rim', back ? off : late, back ? 0.48 : 0.32)
        hit('bongo', compound ? 4 : 3, back ? 0.28 : 0.18)
        break
      case '华尔兹':
        hit(first ? 'kick' : 'rim', 0, first ? 0.68 : last ? 0.39 : 0.52)
        if (!first) hit('hat', 0, 0.23)
        hit('swish', off, 0.19)
        break
      case '6/8 抒情':
        hit(back ? 'rim' : 'kick', 0, first ? 0.7 : 0.56)
        hit('shake', 0, 0.34)
        hit('hat', 4, 0.21)
        hit('hat', 8, 0.32)
        if (last) hit('box', 8, 0.25)
        break
    }
  }
  return pattern
}
