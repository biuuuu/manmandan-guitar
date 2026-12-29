import { test } from 'node:test'
import assert from 'node:assert/strict'
import { duration, shapes, lessons, pitch, fingerOf, clampBpm } from '../../src/lib/music.ts'

test('标准调弦及参考音高', () => {
  assert.deepEqual(
    [6, 5, 4, 3, 2, 1].map((string) => pitch({ string, fret: 0 }).full),
    ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  )
  assert.equal(pitch({ string: 1, fret: 5 }).frequency, 440)
  assert.equal(pitch({ string: 2, fret: 1 }).full, 'C4')
  assert.equal(pitch({ string: 2, fret: 5 }).midi, pitch({ string: 1, fret: 0 }).midi)
  assert.deepEqual(
    lessons[2].steps.map((s) => pitch(s.notes[0]).full),
    ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'],
  )
})
test('所有课堂数据都有完整小节，谱上的弦、品和指法都可用', () => {
  assert.equal(lessons.length, 8)
  for (const lesson of lessons) {
    assert.equal(lesson.steps.length % (4 * lesson.division), 0)
    for (const step of lesson.steps) {
      assert.ok(step.notes.length > 0)
      const seen = new Set()
      for (const note of step.notes) {
        assert.ok(note.string >= 1 && note.string <= 6 && !seen.has(note.string))
        seen.add(note.string)
        assert.ok(note.fret >= 0 && note.fret <= 5)
        assert.ok(fingerOf(note) >= 0 && fingerOf(note) <= 4)
        assert.equal(fingerOf(note) === 0, note.fret === 0)
        if (step.chord) assert.ok(shapes[step.chord].includes(note))
      }
    }
  }
})
test('六种和弦按法对应的音名正确', () => {
  const values = { Am: 'ACE', C: 'CEG', Em: 'EGB', G: 'GBD', D: ['D', 'F♯', 'A'], Dm: 'DFA' }
  for (const name of Object.keys(values)) {
    assert.deepEqual(new Set(shapes[name].map((p) => pitch(p).name)), new Set(values[name]))
  }
  const held = shapes.Am.filter((p) => p.fret > 0 && p.finger !== 3)
  assert.deepEqual(
    held,
    shapes.C.filter((p) => p.fret > 0 && p.finger !== 3),
  )
})
test('熟悉的拨弦顺序和逐步增加的伴奏', () => {
  for (const i of [3, 4])
    assert.equal(lessons[i].steps.map((s) => s.notes[0].string).join(''), '53231343'.repeat(i === 3 ? 1 : 2))
  const solo = lessons[1].steps.map((s) => s.notes[0])
  assert.deepEqual(
    lessons[5].steps.map((s) => s.notes[0]),
    solo,
  )
  assert.deepEqual(
    lessons[6].steps.filter((_, i) => i % 2 === 0),
    lessons[5].steps,
  )
  assert.deepEqual(
    lessons[5].steps.map((s) => s.notes.length),
    [2, 1, 1, 1, 2, 1, 1, 1],
  )
})
test('四分、八分音符时值和速度边界', () => {
  assert.equal(duration(60, 1), 1)
  assert.equal(duration(60, 2), 0.5)
  assert.equal(duration(120, 2), 0.25)
  assert.equal(clampBpm(160), 140)
  assert.equal(clampBpm(0), 30)
})
