import type { Step } from './music.ts'

export type LegatoKind = 'slide' | 'hammer' | 'pull'
export type LegatoLink = {
  kind: LegatoKind
  string: number
  fromFret: number
  toFret: number
}

// 谱面连线（sl. / H / P）与音频滑音/击勾弦共用同一份配对规则，支持双音同时滑音并保留方向。
export function legatoLinks(
  prev?: Pick<Step, 'notes' | 'rest' | 'technique'>,
  curr?: Pick<Step, 'notes' | 'rest'>,
): LegatoLink[] {
  if (!prev || prev.rest || !curr || curr.rest) return []
  const kind = prev.technique
  if (kind !== 'slide' && kind !== 'hammer' && kind !== 'pull') return []
  return prev.notes.flatMap((p) => {
    if (p.unknownFret || p.harmonic) return []
    const q = curr.notes.find(
      (n) => n.string === p.string && !n.unknownFret && !n.harmonic && n.fret !== p.fret,
    )
    return q ? [{ kind, string: p.string, fromFret: p.fret, toFret: q.fret }] : []
  })
}

// 发声与动画共用过弦顺序。原谱保留指定的弦组，入门练习里整把和弦的上扫只带细弦。
export function articulation(
  { notes, stroke, technique }: Pick<Step, 'notes' | 'stroke' | 'technique'>,
  exact = false,
) {
  if (technique === 'arp' || technique === 'roll' || technique === 'strum') {
    return {
      notes: [...notes].sort((a, b) => b.string - a.string),
      stroke: technique === 'strum' ? ('down' as const) : undefined,
      gap: technique === 'roll' ? 0.035 : technique === 'arp' ? 0.025 : 0.015,
    }
  }
  if (!stroke) return { notes, stroke, gap: 0 }
  let order = notes
  if (exact) order = [...notes].sort((a, b) => (stroke === 'up' ? a.string - b.string : b.string - a.string))
  else if (stroke === 'up' && notes.length > 1 && notes[0].string > notes.at(-1)!.string)
    order = notes.filter((p) => p.string <= 4).reverse()
  return { notes: order, stroke, gap: 0.018 }
}
