import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Board } from '../../src/components/Board'
import { RhythmicTab } from '../../src/components/RhythmicTab'
import template from '../../src/data/scores/TEMPLATE.score.json'
import { validateScoreDoc } from '../../src/data/scores/schema'
import { defaults } from '../../src/hooks/player'
import { pitch } from '../../src/lib/music'
import { arrange } from '../../src/lib/repertoire'

it('自然泛音保留 12 品标记，并说明是轻触而非按弦', () => {
  const score = validateScoreDoc({
    ...template,
    layers: [
      {
        label: '泛音',
        tip: '轻触品丝',
        measures: [
          {
            beats: 2,
            unit: 4,
            events: [{ length: '2', notes: [{ string: 2, fret: 12, harmonic: 'natural' }] }],
          },
        ],
      },
    ],
    vocalLyrics: [],
  })
  const lesson = arrange(score, 0)
  const note = lesson.steps[0].notes[0]
  expect(note.harmonic).toBe('natural')
  // 第 12 品自然泛音与同位置按弦音高相同；当前播放器使用普通音色模拟该音高。
  expect(pitch(note, 3).midi).toBe(pitch({ string: 2, fret: 12 }, 3).midi)
  render(
    <RhythmicTab lesson={lesson} cursor={0} peek={null} seek={vi.fn()} prefs={defaults} setPrefs={vi.fn()} />,
  )
  expect(screen.getByRole('button', { name: /2 弦 12 品自然泛音/ })).toHaveTextContent('<12>')

  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  try {
    const board = render(
      <Board
        notes={[note]}
        marks={[]}
        mode="指法"
        setMode={vi.fn()}
        onPluck={vi.fn()}
        collapsible
        maxFret={12}
      />,
    )
    expect(screen.getByText(/自然泛音：轻触第 12 品品丝正上方，不要按下/)).toBeVisible()
    expect(screen.getByText(/左手轻触第 12 品品丝正上方/)).toBeVisible()
    expect(board.container.querySelector('.position.active')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('2 弦 12 品自然泛音'),
    )
    // 高把位实际练习页按品位显示，仍须明确说明泛音的轻触动作。
    board.rerender(
      <Board
        notes={[note]}
        marks={[]}
        mode="指法"
        setMode={vi.fn()}
        onPluck={vi.fn()}
        collapsible
        maxFret={12}
        showFrets
      />,
    )
    expect(board.container.querySelector('.finger-readout')).toHaveTextContent(
      '轻触第 12 品品丝正上方，不要按下',
    )
  } finally {
    canvas.mockRestore()
  }
})
