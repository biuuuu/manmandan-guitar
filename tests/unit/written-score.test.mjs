import test from 'node:test'
import assert from 'node:assert/strict'
import { notate, values } from '../../src/lib/notation.ts'
import { measureRanges, scoreDivision, scoreSteps } from '../../src/lib/tablature.ts'

const event = (length, string, fret, extras) => ({ length, notes: [{ string, fret }], ...extras })

const measures = [
  { beats: 4, events: [event('d2', 5, 6), event('4', 4, 9, { lyric: '啊' })] },
  { beats: 2, events: [event('4', 4, 9, { hold: true }), { length: '4', notes: [], rest: true }] },
  {
    beats: 4,
    events: [
      event('t8', 2, 8),
      event('t8', 2, 11),
      event('t8', 1, 7),
      event('32', 3, 12),
      event('32', 2, 15),
      event('16', 2, 12),
      event('8', 3, 8),
      event('2', 6, 7),
    ],
  },
]

const score = {
  division: scoreDivision,
  steps: scoreSteps(measures),
  barBeats: measures.map(({ beats }) => beats),
}

test('变拍谱按小节本身的拍数切分，续音跨拍号仍指向第一次拨响的位置', () => {
  assert.deepEqual(measureRanges(score), [
    { start: 0, end: 96, beats: 4 },
    { start: 96, end: 144, beats: 2 },
    { start: 144, end: 240, beats: 4 },
  ])
  const [firstBar, secondBar, thirdBar] = notate(score)
  assert.deepEqual([firstBar.length, secondBar.length, thirdBar.length], [2, 2, 8])
  assert.equal(firstBar[1].toTie, true)
  assert.deepEqual(secondBar[0], {
    index: 96,
    attack: 72,
    span: 24,
    duration: 2,
    fromTie: true,
    toTie: false,
  })
  assert.equal(score.steps[72].lyric, '啊')
  assert.equal(score.steps[96].lyric, undefined)
  assert.equal(score.steps[secondBar[1].index].rest, true)
})

test('八分三连音和三十二分音符共用谱面与播放器的起音位置', () => {
  const notes = notate(score)[2]
  assert.deepEqual(
    notes.map(({ index }) => index),
    [144, 152, 160, 168, 171, 174, 180, 192],
  )
  assert.deepEqual(
    notes.map(({ span }) => span),
    [8, 8, 8, 3, 3, 6, 12, 48],
  )
  assert.deepEqual(
    notes.slice(0, 3).map(({ tuplet }) => tuplet),
    ['start', 'middle', 'end'],
  )
  assert.equal(values[notes[0].duration].name, '八分三连音')
  assert.equal(values[notes[3].duration].name, '三十二分音符')
  assert.deepEqual(
    notes.slice(3, 5).map(({ beam32 }) => beam32),
    ['start', 'end'],
  )
  assert.deepEqual(
    notes.map(({ index }) => score.steps[index].hold),
    Array(8).fill(undefined),
  )
})

test('四分三连音在两拍内均匀起音并显示三连音括号', () => {
  const steps = scoreSteps([
    { beats: 4, events: [event('t4', 1, 4), event('t4', 1, 5), event('t4', 1, 7), event('2', 1, 8)] },
  ])
  const bar = notate({ division: scoreDivision, barBeats: [4], steps })[0]
  assert.deepEqual(
    bar.map((note) => note.index),
    [0, 16, 32, 48],
  )
  assert.deepEqual(
    bar.slice(0, 3).map((note) => note.tuplet),
    ['start', 'middle', 'end'],
  )
  assert.equal(values[bar[0].duration].name, '四分三连音')
})
