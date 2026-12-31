import assert from 'node:assert/strict'
import test from 'node:test'
import { songGrips } from '../../src/lib/fretting.ts'
import { pluckingFingers } from '../../src/lib/music.ts'
import { arrange } from '../../src/lib/repertoire.ts'
import { songs } from '../../src/data/scores/index.ts'

const pos = (string, fret) => ({ string, fret })

test('双音按弦号分配右手指法，两根低音弦同时拨时也有两根不同的手指', () => {
  const fingers = (...strings) => pluckingFingers(strings.map((s) => pos(s, 0))).map((p) => p.code)
  assert.deepEqual(fingers(4), ['p'])
  assert.deepEqual(fingers(4, 3), ['p', 'i'])
  assert.deepEqual(fingers(4, 6), ['i', 'p'])
  assert.deepEqual(fingers(6, 4), ['p', 'i'])
  assert.deepEqual(fingers(1, 2), ['a', 'm'])
})

test('跳到和弦中间也能找到完整手形，计时格复用手形，休止和新和弦不残留旧提示', () => {
  const steps = [
    { chord: 'Am', notes: [pos(5, 0)] },
    { notes: [pos(5, 0)], hold: true },
    { notes: [pos(3, 2)] },
    { rest: true, notes: [] },
    { chord: 'Em', notes: [pos(4, 2)] },
    { chordLabel: '未知', notes: [pos(5, 0)] },
  ]
  const before = structuredClone(steps)
  const [start, tick, inside, rest, next, unknown] = songGrips(steps)
  assert.equal(tick, start)
  assert.equal(start.kept.length, 3)
  assert.equal(inside.name, 'Am')
  assert.equal(inside.notes[0].finger, 3)
  assert.equal(rest, undefined)
  assert.equal(next.name, 'Em')
  assert.equal(next.kept.length, 2)
  assert.equal(unknown, undefined)
  assert.deepEqual(steps, before)
})

test('同弦加按可以保留低品，空弦和指定指法优先，横按不能封住要弹的空弦', () => {
  const [extra, open, assigned, barre] = songGrips([
    { chord: 'Fmaj7', notes: [pos(2, 3)] },
    { notes: [pos(2, 0)] },
    { notes: [{ ...pos(2, 3), finger: 3 }] },
    { chord: 'F', notes: [pos(3, 0)] },
  ])
  assert.equal(extra.notes[0].finger, 4)
  assert.deepEqual(
    extra.kept.find((p) => p.string === 2),
    { ...pos(2, 1), finger: 1 },
  )
  assert.ok(!open.kept.some((p) => p.string === 2))
  assert.equal(assigned.notes[0].finger, 3)
  assert.ok(!assigned.kept.some((p) => p.finger === 3))
  assert.ok(!barre.kept.some((p) => p.finger === 1))
})

test('原谱的不同把位覆盖同名标准和弦，未给指法的高品只显示品号', () => {
  const [custom, high] = songGrips([
    { chord: 'C', chordShape: 'X35553', notes: [pos(5, 3)] },
    { chord: 'Fmaj7', notes: [pos(1, 9)] },
  ])
  assert.equal(custom.byFret, true)
  assert.equal(custom.positions.length, 5)
  assert.equal(custom.positions.find((p) => p.string === 1).fret, 3)
  assert.equal(high.byFret, true)
  assert.equal(high.notes[0].finger, undefined)
  assert.deepEqual(high.kept, [])
})

test('逐层检查曲库，留指不挡住当前音，同一手指不同时按在不同品上', () => {
  for (const song of songs) {
    for (const i of song.layers.keys()) {
      const { steps } = arrange(song, i)
      const grips = songGrips(steps)
      assert.equal(grips.length, steps.length)
      for (const grip of new Set(grips)) {
        if (!grip) continue
        const name = song.id + ' ' + grip.name
        for (const p of grip.kept) {
          assert.ok(p.fret > 0, name)
          assert.ok(!grip.notes.some((q) => q.string === p.string && q.fret < p.fret), name)
        }
        if (grip.byFret) continue
        const fingers = new Map()
        for (const p of [...grip.kept, ...grip.notes]) {
          if (!p.fret) continue
          assert.ok(p.finger >= 1 && p.finger <= 4, name)
          if (fingers.has(p.finger)) assert.equal(fingers.get(p.finger), p.fret, name)
          fingers.set(p.finger, p.fret)
        }
      }
    }
  }
})
