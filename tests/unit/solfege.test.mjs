import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nameOf, pitch, sungName, lessons } from '../../src/lib/music.ts'
import {
  degrees,
  initialSinging,
  modes,
  ranges,
  notesInRange,
  lengths,
  questions,
  scaleLesson,
  singingOffset,
} from '../../src/lib/solfege.ts'

test('唱名与第 3 课的弦品、简谱和升降号一致', () => {
  assert.deepEqual(
    degrees.map((d) => d.full),
    ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'],
  )
  assert.deepEqual(
    degrees.map((d) => d.syllable),
    ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'],
  )
  assert.deepEqual(
    degrees.map((d) => d.number),
    ['1', '2', '3', '4', '5', '6', '7', '1'],
  )
  assert.deepEqual(
    degrees.map((d) => d.pos),
    lessons[2].steps.map((s) => s.notes[0]),
  )
  assert.equal(sungName('B♭'), '♭Si')
  assert.equal(sungName('F♯'), '♯Fa')
  assert.equal(nameOf(68).syllable, '♯Sol')
})
test('上下行、往返和跳进的音域和次序正确', () => {
  const notes = (r, d) => scaleLesson(r, d).steps.map((s) => pitch(s.notes[0]).midi)
  const full = [48, 50, 52, 53, 55, 57, 59, 60]
  assert.deepEqual(notes('完整音阶', '上行'), full)
  assert.deepEqual(notes('三个音', '下行'), [52, 50, 48])
  assert.deepEqual(notes('五个音', '往返'), [48, 50, 52, 53, 55, 53, 52, 50, 48])
  assert.deepEqual(notes('五个音', '跳进'), [48, 52, 50, 53, 52, 55])
})
test('题目限定在选中的音域，唱名选项不重复，听音记忆相邻的音不同', () => {
  for (const mode of modes.slice(1))
    for (const [j, range] of ranges.entries()) {
      const choices = notesInRange(range, mode)
      assert.equal(choices.length, [3, 5, mode === '指板找音' ? 8 : 7][j])
      if (mode !== '指板找音') assert.equal(new Set(choices.map((c) => c.syllable)).size, choices.length)
      for (const [n, length] of lengths.entries()) {
        for (let k = 0; k < 12; k++) {
          const tasks = questions({ ...initialSinging, mode, range, length })
          assert.equal(tasks.length, 8)
          assert.ok(tasks.every((t) => t.length === (mode === '听音记忆' ? n + 2 : 1)))
          const ids = tasks.flat()
          assert.ok(ids.every((id, i) => choices[id] && id !== ids[i - 1]))
          assert.equal(new Set(ids).size, choices.length)
        }
      }
    }
})
test('跟唱按最接近的八度判断，保留音分偏差的正负方向', () => {
  for (const d of degrees)
    for (const octave of [0.5, 1, 2]) {
      const hz = d.frequency * octave
      assert.ok(Math.abs(singingOffset(hz, d.frequency)) < 0.01)
      assert.ok(Math.abs(singingOffset(hz * 2 ** (65 / 1200), d.frequency) - 65) < 0.01)
      assert.ok(Math.abs(singingOffset(hz * 2 ** (-110 / 1200), d.frequency) + 110) < 0.01)
    }
})
