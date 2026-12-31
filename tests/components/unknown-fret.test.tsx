import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Board } from '../../src/components/Board'
import { RhythmicTab } from '../../src/components/RhythmicTab'
import { defaults } from '../../src/hooks/player'
import { audio } from '../../src/lib/audio'
import { arrange } from '../../src/lib/repertoire'
import { validateScoreDoc } from '../../src/data/scores/schema'
import template from '../../src/data/scores/TEMPLATE.score.json'
import { loc, type Position } from '../../src/lib/music'

it('谱面保留未知品位的拨弦位置，不提示空弦或播放占位音高', () => {
  // 用一小节虚构数据覆盖从曲谱解析到渲染和播放的完整链路。
  const score = validateScoreDoc({
    ...template,
    layers: [
      {
        label: '测试',
        tip: '未知品位',
        measures: [
          {
            beats: 2,
            unit: 4,
            events: [
              { length: '8', notes: [{ string: 5, fret: 0, unknownFret: true }] },
              { length: 'd4', notes: [], rest: true },
            ],
          },
        ],
      },
    ],
    vocalLyrics: [],
  })
  const lesson = arrange(score, 0)
  const note = lesson.steps[0].notes[0] as Position
  expect(note).toMatchObject({ string: 5, unknownFret: true })
  expect(loc(note)).toBe('5 弦 品位未标')

  const sample = vi.spyOn(audio as unknown as { sample: (...args: unknown[]) => AudioBuffer }, 'sample')
  const damp = vi.spyOn(audio, 'damp')
  try {
    audio.pluck([note], 0)
    expect(sample).not.toHaveBeenCalled()
    expect(damp).not.toHaveBeenCalled()
  } finally {
    sample.mockRestore()
    damp.mockRestore()
  }

  render(
    <RhythmicTab lesson={lesson} cursor={0} peek={null} seek={vi.fn()} prefs={defaults} setPrefs={vi.fn()} />,
  )
  const beat = screen.getByRole('button', { name: /5 弦 品位未标/ })
  expect(beat.querySelector('[data-string="5"] .tab-number')).toHaveTextContent('×')
  expect(beat.querySelector('[data-string="5"] .tab-number')).not.toHaveAttribute('data-fret')
})

it('互动指板不会把未知品位误显示为当前空弦', () => {
  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  const note: Position = { string: 5, fret: 0, unknownFret: true }
  render(<Board notes={[note]} marks={[]} mode="指法" setMode={vi.fn()} onPluck={vi.fn()} collapsible />)
  expect(screen.getByText(/原谱只标出拨弦，品位未标/)).toBeVisible()
  expect(screen.getByText('5 弦 品位未标')).toBeVisible()
  expect(screen.getByRole('button', { name: /^5 弦 空弦/ })).not.toHaveAttribute('aria-pressed', 'true')
  canvas.mockRestore()
})
