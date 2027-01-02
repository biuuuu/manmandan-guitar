import test from 'node:test'
import assert from 'node:assert/strict'
import { articulation, legatoLinks } from '../../src/lib/articulation.ts'
import { songs } from '../../src/data/scores/index.ts'
import { arrange } from '../../src/lib/repertoire.ts'

test('legatoLinks 正确识别单音上滑、双音下滑、击弦、勾弦，并过滤无效目标', () => {
  assert.deepEqual(
    legatoLinks({ notes: [{ string: 5, fret: 2 }], technique: 'slide' }, { notes: [{ string: 5, fret: 7 }] }),
    [{ kind: 'slide', string: 5, fromFret: 2, toFret: 7 }],
  )
  assert.deepEqual(
    legatoLinks(
      {
        notes: [
          { string: 3, fret: 9 },
          { string: 2, fret: 9 },
        ],
        technique: 'slide',
      },
      {
        notes: [
          { string: 3, fret: 6 },
          { string: 2, fret: 6 },
        ],
      },
    ),
    [
      { kind: 'slide', string: 3, fromFret: 9, toFret: 6 },
      { kind: 'slide', string: 2, fromFret: 9, toFret: 6 },
    ],
  )
  assert.deepEqual(
    legatoLinks({ notes: [{ string: 1, fret: 7 }], technique: 'pull' }, { notes: [{ string: 1, fret: 4 }] }),
    [{ kind: 'pull', string: 1, fromFret: 7, toFret: 4 }],
  )
  assert.deepEqual(
    legatoLinks(
      { notes: [{ string: 2, fret: 1 }], technique: 'hammer' },
      { notes: [{ string: 2, fret: 3 }] },
    ),
    [{ kind: 'hammer', string: 2, fromFret: 1, toFret: 3 }],
  )
  // 同品延音、休止、未知品位、自然泛音以及非连奏技巧不产生连音对
  assert.deepEqual(
    legatoLinks({ notes: [{ string: 2, fret: 3 }], technique: 'slide' }, { notes: [{ string: 2, fret: 3 }] }),
    [],
  )
  assert.deepEqual(
    legatoLinks({ notes: [{ string: 2, fret: 3 }], technique: 'slide' }, { notes: [], rest: true }),
    [],
  )
  assert.deepEqual(
    legatoLinks(
      { notes: [{ string: 2, fret: 0, unknownFret: true }], technique: 'slide' },
      { notes: [{ string: 2, fret: 3 }] },
    ),
    [],
  )
  assert.deepEqual(
    legatoLinks(
      { notes: [{ string: 2, fret: 12, harmonic: 'natural' }], technique: 'slide' },
      { notes: [{ string: 2, fret: 3 }] },
    ),
    [],
  )
  assert.deepEqual(
    legatoLinks({ notes: [{ string: 2, fret: 1 }], technique: 'arp' }, { notes: [{ string: 2, fret: 3 }] }),
    [],
  )
})

test('articulation 保留原谱扫弦弦序与琶音/轮扫错开间隔', () => {
  const down = articulation(
    {
      notes: [
        { string: 1, fret: 0 },
        { string: 5, fret: 3 },
      ],
      stroke: 'down',
    },
    true,
  )
  assert.deepEqual(
    down.notes.map((n) => n.string),
    [5, 1],
  )
  assert.equal(down.gap, 0.018)
  assert.equal(articulation({ notes: [{ string: 3, fret: 0 }], technique: 'arp' }).gap, 0.025)
  assert.equal(articulation({ notes: [{ string: 3, fret: 0 }], technique: 'roll' }).gap, 0.035)
})

test('《画（弹唱）》的滑音和勾弦都能准确配对到目标音', () => {
  const hua = arrange(
    songs.find((s) => s.id === 'hua-zhao-lei'),
    0,
  )
  const found = []
  for (let i = 0; i < hua.steps.length; i++) {
    const s = hua.steps[i]
    if (s.hold || s.rest || (s.technique !== 'slide' && s.technique !== 'pull')) continue
    let j = i + 1
    while (j < hua.steps.length && hua.steps[j].hold) j++
    found.push(...legatoLinks(s, hua.steps[j]))
  }
  // 第 4、12 小节 B(5弦2->7)，第 5、13 小节 E(3/2弦9->6)，第 7、15 小节 G#m(1弦7->4)
  assert.equal(found.length, 8)
  assert.equal(found.filter((l) => l.kind === 'slide' && l.toFret > l.fromFret).length, 2)
  assert.equal(found.filter((l) => l.kind === 'slide' && l.toFret < l.fromFret).length, 4)
  assert.equal(found.filter((l) => l.kind === 'pull').length, 2)
})
