import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pitch, shapes, fingerOf } from '../../src/lib/music.ts'
import { arrange, drills, chordLesson, chordNames, transitionHint } from '../../src/lib/repertoire.ts'
import { songs } from '../../src/data/scores/index.ts'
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
  for (const song of songs.filter((s) => ['star', 'joy', 'brother'].includes(s.id))) {
    const barCount = song.layers[0].measures.length
    const [melody, bass, full] = [0, 1, 2].map((i) => arrange(song, i).steps)
    assert.equal(melody.length, barCount * 96)
    assert.equal(melody.length % 192, 0)
    assert.equal(bass.filter((s) => s.writtenLength && s.notes.length === 2).length, barCount)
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
test('完整指弹曲《胡广生》72 小节均严格为 4/4，三层时间线对齐且弦品合法', () => {
  const song = songs.find((s) => s.id === 'huguangsheng')
  assert.ok(song)
  assert.equal(song.layers[0].measures.length, 72)
  assert.equal(song.playback.capo, 2)
  assert.equal(song.playback.bpm, 80)
  const [melody, bass, full] = [0, 1, 2].map((i) => arrange(song, i))
  for (const layer of [melody, bass, full]) {
    assert.equal(layer.division, 24)
    assert.equal(layer.steps.length, 72 * 96)
    assert.equal(layer.capo, 2)
  }
  for (const [i, s] of full.steps.entries()) {
    assert.equal(melody.steps[i].hold, s.hold)
    assert.equal(bass.steps[i].hold, s.hold)
    assert.equal(melody.steps[i].notes.length, 1)
    assert.ok(bass.steps[i].notes.length <= 2)
    assert.equal(new Set(s.notes.map((p) => p.string)).size, s.notes.length)
    assert.ok(s.notes.every((p) => p.string >= 1 && p.string <= 6 && p.fret >= 0 && p.fret <= 13))
    if (!s.hold) {
      assert.equal(melody.steps[i].notes[0].string, Math.min(...s.notes.map((p) => p.string)))
      if (s.notes.length >= 2) {
        assert.equal(bass.steps[i].notes.at(-1).string, Math.max(...s.notes.map((p) => p.string)))
      }
    }
  }
  const sections = full.steps.flatMap((s, i) => (s.section ? [[Math.floor(i / 96) + 1, s.section]] : []))
  assert.deepEqual(sections, [
    [1, '前奏'],
    [7, '主歌'],
    [25, '副歌'],
    [32, '间奏'],
    [41, '主歌再现'],
    [49, '副歌再现'],
    [65, '间奏2'],
    [69, '尾声'],
  ])
  assert.ok(full.vocalLyrics && full.vocalLyrics.length > 180)
  for (const v of full.vocalLyrics) {
    assert.ok(v.bar >= 0 && v.bar < 72, `bar out of range: ${v.bar}`)
    assert.ok(v.at >= 0 && v.at < 96, `at out of range: ${v.at}`)
  }
  assert.equal(
    full.vocalLyrics
      .filter((v) => v.bar === 8)
      .map((v) => v.text)
      .join(''),
    '一个乌的黑团团',
  )
  assert.equal(
    full.vocalLyrics
      .filter((v) => v.bar >= 67)
      .map((v) => v.text)
      .join(''),
    '下个清明我去音书祭你还听还静',
  )
})
test('弹唱曲《不分手的恋爱》59 小节均为 2/4，三层时长对齐且不含空小节', () => {
  const song = songs.find((s) => s.id === 'breakup')
  assert.ok(song)
  assert.equal(song.layers[0].measures.length, 59)
  assert.equal(song.layers[0].measures[0].beats, 2)
  assert.equal(song.playback.capo, 2)
  assert.equal(song.playback.bpm, 85)
  for (const layerIdx of [0, 1, 2]) {
    const lesson = arrange(song, layerIdx)
    assert.equal(lesson.division, 24)
    assert.equal(lesson.beatsPerBar, 2)
    assert.equal(lesson.steps.length, 59 * 48)
    assert.ok(lesson.steps.every((s) => s.notes.length > 0))
    assert.ok(lesson.steps.every((s) => s.notes.every((p) => p.string >= 1 && p.string <= 6 && p.fret <= 5)))
  }
  const full = arrange(song, 2)
  const sections = full.steps.flatMap((s, i) => (s.section ? [[Math.floor(i / 48) + 1, s.section]] : []))
  assert.deepEqual(sections, [
    [1, '前奏'],
    [9, '扫弦起'],
    [17, '主歌'],
    [39, '过渡'],
    [41, '副歌'],
    [57, '尾奏'],
  ])
})
test('《胡广生（弹唱版）》72 小节均为 4/4、0–3 品开放把位且三层对齐；公版曲与弹唱版歌词对齐', () => {
  const simple = songs.find((s) => s.id === 'huguangsheng-simple')
  assert.ok(simple)
  assert.equal(simple.layers[0].measures.length, 72)
  assert.equal(simple.playback.bpm, 85)
  assert.equal(simple.playback.capo, 2)
  for (const layerIdx of [0, 1, 2]) {
    const lesson = arrange(simple, layerIdx)
    assert.equal(lesson.division, 24)
    assert.equal(lesson.beatsPerBar, 4)
    assert.equal(lesson.steps.length, 72 * 96)
    assert.ok(lesson.steps.every((s) => s.notes.every((p) => p.string >= 1 && p.string <= 6 && p.fret <= 3)))
    assert.ok(lesson.vocalLyrics && lesson.vocalLyrics.length > 180)
  }
  const full = arrange(simple, 2)
  for (const v of full.vocalLyrics) {
    assert.ok(v.bar >= 0 && v.bar < 72, `bar out of range: ${v.bar}`)
    assert.ok(v.at >= 0 && v.at < 96, `at out of range: ${v.at}`)
    assert.ok(v.text.length > 0)
  }
  assert.equal(
    full.vocalLyrics
      .filter((v) => v.bar === 8)
      .map((v) => v.text)
      .join(''),
    '一个乌的黑团团',
  )
  assert.equal(
    full.vocalLyrics
      .filter((v) => v.bar >= 67)
      .map((v) => v.text)
      .join(''),
    '下个清明我去音书祭你还听还静',
  )
  const star = arrange(
    songs.find((s) => s.id === 'star'),
    0,
  )
  assert.equal(star.steps.filter((s) => s.lyric).length, star.steps.filter((s) => !s.hold).length)
  assert.equal(star.steps.filter((s) => s.lyric).length, 42)
  const brother = arrange(
    songs.find((s) => s.id === 'brother'),
    0,
  )
  assert.equal(brother.steps.filter((s) => s.lyric).length, brother.steps.filter((s) => !s.hold).length)
  assert.equal(brother.steps.filter((s) => s.lyric).length, 32)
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
