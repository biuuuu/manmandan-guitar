import test from 'node:test'
import assert from 'node:assert/strict'
import { measureRanges } from '../../src/lib/tablature.ts'
import { practiceTempo, restorePoint } from '../../src/lib/practice.ts'

const measures = measureRanges({ steps: Array(20), division: 2, barBeats: [4, 2, 4] })
const loop = { first: 2, last: 2, every: 2, increment: 5, ceiling: 72 }

test('变拍小节按真实起点恢复，末尾不进入下一小节', () => {
  for (const [cursor, expected] of [
    [4, 8],
    [8, 8],
    [11, 11],
    [12, 8],
    [20, 8],
  ]) {
    assert.deepEqual(restorePoint({ cursor, loop }, measures), { cursor: expected, loop })
  }
})
test('数据过期后仍保留有效游标，越界的循环和无效游标丢弃', () => {
  for (const patch of [
    { last: 4 },
    { first: 0 },
    { last: 1 },
    { every: -1 },
    { ceiling: 180 },
    { increment: 0 },
  ]) {
    assert.deepEqual(restorePoint({ cursor: 19, loop: { ...loop, ...patch } }, measures), {
      cursor: 19,
      loop: null,
    })
  }
  for (const raw of [null, undefined, 'bad', {}, { cursor: 1.5 }, { cursor: 20 }, { cursor: -1 }]) {
    assert.deepEqual(restorePoint(raw, measures), { cursor: 0, loop: null })
  }
  assert.deepEqual(restorePoint({ cursor: 3, loop }, []), { cursor: 0, loop: null })
})
test('按指定遍数提速，达到上限后不超速，手动调快也不倒退', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7].map((lap) => practiceTempo(60, lap, loop)),
    [60, 60, 65, 65, 70, 70, 72, 72],
  )
  assert.equal(practiceTempo(88, 10, loop), 88)
  assert.equal(practiceTempo(60, 10, null), 60)
  assert.equal(practiceTempo(60, 10, { ...loop, every: 0 }), 60)
})
