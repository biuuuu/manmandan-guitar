import test from 'node:test'
import assert from 'node:assert/strict'
import { lessons, shapes } from '../../src/lib/music.ts'
import { arrange, chordLesson, drills } from '../../src/lib/repertoire.ts'
import { songs } from '../../src/data/scores/index.ts'
import { scaleLesson, ranges, directions } from '../../src/lib/solfege.ts'
import { canUseCrosses, crossMask, fitMeasure, notate, tabStyleFor, values } from '../../src/lib/notation.ts'

const chords = Object.keys(shapes).flatMap((name) => [chordLesson(name, false), chordLesson(name, true)])
const scales = ranges.flatMap((range) => directions.map((dir) => scaleLesson(range, dir)))
const tunes = songs.flatMap((song) => song.layers.map((_, layer) => arrange(song, layer)))
const exercise = (rhythm) => ({
  division: 2,
  steps: [...rhythm].map((c) => ({ hold: c === '-', notes: [{ string: 1, fret: 0 }] })),
})

test('课程、三层练习曲、基本功、所有和弦与音阶转换后，每次起音和小节时长都与原谱一致', () => {
  for (const lesson of [...lessons, ...drills, ...chords, ...scales, ...tunes]) {
    const bars = notate(lesson)
    const notes = bars.flat()
    const { steps, division, id } = lesson
    assert.deepEqual(
      notes.filter((n) => !n.fromTie).map((n) => n.index),
      steps.flatMap((s, i) => (s.hold ? [] : [i])),
      id,
    )
    let i = 0
    for (const [bi, bar] of bars.entries()) {
      const perBar = (lesson.barBeats ? lesson.barBeats[bi] : (lesson.beatsPerBar ?? 4)) * division
      const width = Math.min(steps.length - i, perBar)
      assert.equal(
        bar.reduce((a, n) => a + n.duration, 0),
        (width * 2) / division,
        id,
      )
      for (const note of bar) {
        assert.equal(note.index, i, id)
        assert.equal(note.duration, (note.span * 2) / division, id)
        assert.ok(values[note.duration], id)
        assert.equal(note.toTie, !!steps[i + note.span]?.hold, id)
        assert.ok(!steps[note.attack].hold, id)
        assert.equal(note.fromTie, !!steps[i].hold, id)
        for (let k = 0; k < note.span; k++) {
          if (k || note.fromTie) assert.ok(steps[i + k].hold, id)
        }
        i += note.span
      }
    }
    assert.equal(i, steps.length, id)
  }
})

test('半拍按拍连杠，落单的音使用符尾，点后半拍和跨小节延音保持起音地址', () => {
  assert.deepEqual(
    notate(lessons[3])[0].map((n) => n.beam),
    Array(4).fill(['start', 'end']).flat(),
  )
  const hgs = arrange(
    songs.find((s) => s.id === 'huguangsheng'),
    2,
  )
  const hgsBars = notate(hgs)
  assert.equal(hgsBars.length, 72)
  // 第 12 小节第 4 拍：八分 + 十六分 + 十六分
  assert.deepEqual(
    hgsBars[11].slice(-3).map((n) => [n.duration, n.beam, n.beam16]),
    [
      [1, 'start', undefined],
      [0.5, 'middle', 'start'],
      [0.5, 'end', 'end'],
    ],
  )
  // 第 30 小节第 1 拍：十六分 + 十六分 + 八分
  assert.deepEqual(
    hgsBars[29].slice(0, 3).map((n) => [n.duration, n.beam, n.beam16]),
    [
      [0.5, 'start', 'start'],
      [0.5, 'middle', 'end'],
      [1, 'end', undefined],
    ],
  )
  const dotted = notate(exercise('x--xx---'))[0]
  assert.deepEqual(
    dotted.map((n) => n.duration),
    [3, 1, 4],
  )
  assert.equal(dotted[1].beam, 'flag')
  const syn = notate(exercise('xx--x---'))[0]
  assert.deepEqual(
    syn.map((n) => n.duration),
    [1, 1, 2, 4],
  )
  assert.equal(syn[1].toTie, true)
  assert.equal(syn[2].attack, 1)
  assert.equal(syn[2].fromTie, true)
  const [first, second] = notate(chordLesson('D', false))
  assert.equal(first.at(-1).toTie, true)
  assert.deepEqual(second, [{ index: 4, attack: 3, span: 4, duration: 8, fromTie: true, toTie: false }])
})
test('不足一小节的音阶和录入片段保留原长，不补造休止或起音', () => {
  for (let n = 1; n <= 16; n++) {
    const notes = notate(exercise('x'.repeat(n))).flat()
    assert.equal(notes.length, n)
    assert.equal(notes.at(-1).beam, n % 2 ? 'flag' : 'end')
  }
  assert.deepEqual(
    notate(scaleLesson('三个音', '上行'))
      .flat()
      .map((n) => n.duration),
    [2, 2, 2],
  )
})
test('仅能用给定和弦手形弹出的音才可用 × 省略品号，混排伴奏谱保留扫弦和技巧数字', () => {
  assert.ok(!canUseCrosses({ steps: [{ chord: 'C', notes: [{ string: 1, fret: 1 }] }] }))
  for (const l of [...chords, lessons[4], lessons[7]]) {
    assert.ok(canUseCrosses(l))
    assert.equal(tabStyleFor(l, '和弦 × 谱'), '和弦 × 谱')
    assert.ok(crossMask(l).every((ok, i) => l.steps[i].hold || l.steps[i].rest || ok))
  }
  const hua = arrange(
    songs.find((s) => s.id === 'hua-zhao-lei'),
    0,
  )
  assert.ok(canUseCrosses(hua))
  assert.equal(tabStyleFor(hua, '和弦 × 谱'), '和弦 × 谱')
  const huaMask = crossMask(hua)
  // 第 1 小节分解音全在 C#m(x46654) 内；扫弦、滑音、勾弦及尾声琶音不转成 ×。
  assert.ok(huaMask[0])
  assert.ok(
    hua.steps.every(
      (s, i) =>
        (!s.stroke && s.technique !== 'slide' && s.technique !== 'pull' && s.technique !== 'arp') ||
        !huaMask[i],
    ),
  )
  assert.ok(hua.steps.some((s) => s.staccato))

  const plainSongs = new Set([
    'star',
    'joy',
    'brother',
    'huguangsheng',
    'hong-zhijian-fingerstyle',
    'dayu',
    'laonanhai',
    'yici-jiuhao',
    'local-beautiful-myth',
    'zhiduanqingchang',
    'youhebuke',
  ])
  for (const l of [
    ...tunes.filter((t) => plainSongs.has(t.id.replace(/-\d+$/, ''))),
    ...drills,
    ...scales,
    lessons[0],
    lessons[6],
  ]) {
    assert.ok(!canUseCrosses(l), l.id)
    assert.equal(tabStyleFor(l, '和弦 × 谱'), '进阶', l.id)
    assert.equal(tabStyleFor(l, '入门'), '入门', l.id)
  }
})

test('窄屏按小节分配谱宽，短音和独立歌词有空间且不改变时值', () => {
  const notes = [{ span: 48 }, { span: 24 }, { span: 12 }, { span: 6 }, { span: 3 }, { span: 3 }]
  for (const width of [160, 248, 320, 768]) {
    const { widths, lyricCenters } = fitMeasure(notes, width)
    assert.ok(Math.abs(widths.reduce((sum, n) => sum + n, 0) - width) < 1e-6)
    assert.ok(widths.every((n) => n >= 24))
    assert.ok(widths[0] >= widths[1] && widths[1] >= widths[2])
    const centers = lyricCenters([0, 24, 48, 84, 90, 93].map((at) => ({ at, text: '字' })))
    assert.ok(centers.every((x, i) => x > 0 && x < 1 && (!i || (x - centers[i - 1]) * width > 10)))
  }
  assert.deepEqual(
    notes.map((n) => n.span),
    [48, 24, 12, 6, 3, 3],
  )
})
