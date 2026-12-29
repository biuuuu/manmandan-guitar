import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pitch, shapes, fingerOf } from '../../src/lib/music.ts'
import { arrange, drills, chordLesson, chordNames, transitionHint, songs } from '../../src/lib/repertoire.ts'
import {
  detect,
  centsBetween,
  closestString,
  noteGate,
  nearestNote,
  tuning,
  locations,
} from '../../src/lib/listening.ts'
import { barPlan, defaultMetronome } from '../../src/lib/rhythm.ts'

test('三层指弹共用每个旋律落点，双音可实际按出，延音保留原位置', () => {
  for (const song of songs) {
    const [melody, bass, full] = [0, 1, 2].map((i) => arrange(song, i).steps)
    assert.equal(melody.length, song.bars.length * 8)
    assert.equal(melody.length % 16, 0)
    assert.equal(bass.filter((s) => s.notes.length === 2).length, song.bars.length)
    assert.ok(full.filter((s) => !s.hold).length > melody.filter((s) => !s.hold).length)
    for (const [i, s] of melody.entries()) {
      if (!s.hold) {
        for (const layer of [bass, full]) {
          assert.ok(!layer[i].hold)
          assert.equal(pitch(s.notes[0]).midi, pitch(layer[i].notes[0]).midi)
        }
      } else assert.deepEqual(s.notes[0], melody[i - 1].notes[0])
      const notes = full[i].notes
      assert.equal(new Set(notes.map((p) => p.string)).size, notes.length)
      const fingers = notes.map(fingerOf).filter(Boolean)
      assert.equal(new Set(fingers).size, fingers.length)
      assert.ok(notes.every((p) => p.fret <= 5 && p.string <= 6))
    }
  }
})
test('练习有完整拍数、和弦分解避开禁用弦、转换保留固定手指', () => {
  for (const lesson of drills) assert.equal(lesson.steps.length % (4 * lesson.division), 0)
  for (const name of chordNames) {
    for (const pattern of [true, false]) {
      const steps = chordLesson(name, pattern).steps
      assert.ok(steps.every((s) => shapes[name].includes(s.notes[0])))
      if (!pattern)
        assert.deepEqual(
          steps.filter((s) => !s.hold).map((s) => s.notes[0]),
          shapes[name],
        )
    }
  }
  assert.match(transitionHint('Am', 'C'), /食指、中指不动。无名指移到5 弦 3 品/)
})
test('MPM（pitchy）识别六根弦和前五品，兼容多种采样率、±22 音分、泛音和衰减', () => {
  let worst = 0
  for (const rate of [44100, 48000, 96000]) {
    for (const { frequency, string } of tuning) {
      for (let fret = 0; fret <= 5; fret++)
        for (const off of [-22, 0, 22]) {
          const note = pitch({ string, fret })
          const hz = note.frequency * 2 ** (off / 1200)
          const samples = Float32Array.from({ length: rate > 64000 ? 8192 : 4096 }, (_, i) => {
            const v = (2 * Math.PI * hz * i) / rate
            return (
              (0.23 * Math.sin(v) + 0.29 * Math.sin(2 * v) + 0.09 * Math.sin(3 * v)) *
                Math.exp((-3 * i) / rate) +
              0.003 * Math.cos(525 * i)
            )
          })
          const p = detect(samples, rate)
          const err = Math.abs(centsBetween(p.hz, hz))
          worst = Math.max(worst, err)
          assert.ok(err < 4, '目标 ' + hz + ' → ' + p.hz + ' 误差 ' + err)
          if (!fret) assert.equal(closestString(p.hz).frequency, frequency)
          assert.equal(nearestNote(p.hz).midi, note.midi)
          assert.ok(locations(note.midi).some((p) => p.string === string && p.fret === fret))
        }
    }
  }
  console.log('合成信号最大偏差', worst.toFixed(2), '音分')
})
test('静音和噪声不报音名，防止重复长音连续过关', () => {
  assert.equal(detect(new Float32Array(4096), 48000).hz, 0)
  let seed = 917
  const noise = Float32Array.from({ length: 4096 }, () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647 - 0.5
  })
  assert.equal(detect(noise, 48000).hz, 0)
  const gate = noteGate(),
    tone = { hz: 330, level: 0.04 },
    silent = { hz: 0, level: 0 }
  for (let i = 0; i < 6; i++) assert.ok(!gate(tone, 165))
  assert.deepEqual(
    Array.from({ length: 7 }, () => gate(tone, 330)),
    [false, false, true, false, false, false, false],
  )
  gate(silent, 330)
  gate(silent, 330)
  assert.deepEqual(
    [1, 2, 3].map(() => gate(tone, 330)),
    [false, false, true],
  )
})
test('节拍器在小节边界加速，默数、6/8 和上限均生效，不修改起速', () => {
  const options = {
    ...defaultMetronome,
    ramp: true,
    gaps: true,
    every: 2,
    increment: 3,
    limit: 65,
    division: 2,
  }
  assert.deepEqual(barPlan(15, options), { bar: 1, bpm: 60, quiet: false })
  assert.deepEqual(barPlan(16, options), { bar: 2, bpm: 63, quiet: false })
  assert.deepEqual(barPlan(31, options), { bar: 3, bpm: 63, quiet: true })
  assert.deepEqual(barPlan(32, options), { bar: 4, bpm: 65, quiet: false })
  assert.deepEqual(barPlan(18, { ...options, meter: '6/8' }), { bar: 3, bpm: 63, quiet: true })
  assert.equal(options.bpm, 60)
})
