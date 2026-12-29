import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, chordNames, quickChords, searchChords, starters, stringName } from '../../src/lib/chords.ts'
import { arpeggio, pitch, shapes } from '../../src/lib/music.ts'
import { chordLesson, strumLesson, transitionHint } from '../../src/lib/repertoire.ts'

test('每个按法的起拨提示和实际第一声相同，重复的根音不会改变提示', () => {
  for (const name of chordNames) {
    const { startNote, rootNotes } = catalog[name]
    assert.ok(rootNotes.includes(startNote))
    for (const pattern of [true, false]) {
      const { steps } = chordLesson(name, pattern)
      assert.equal(steps[0].notes[0], startNote)
      assert.ok(steps.every((step) => step.startNote === startNote))
      if (pattern) assert.equal(steps.map((s) => s.notes[0].string).join(''), startNote.string + '3231343')
    }
  }
  // 换成谱面指定的其他起点时，指板也要跟着弦序走。
  assert.equal(arpeggio('Am', '4321')[2].startNote.string, 4)
})

test('扫弦的八个半拍保留运动方向，只在有标记的格子触弦', () => {
  for (const name of chordNames) {
    const down = shapes[name].map((n) => n.string)
    for (const [pattern, mask] of [
      ['只扫正拍', '10101010'],
      ['上下交替', '11111111'],
      ['留空练习', '10110111'],
    ]) {
      const { steps, division } = strumLesson(name, pattern)
      assert.equal(division, 2)
      assert.equal(steps.length, 8)
      for (const [i, step] of steps.entries()) {
        assert.equal(step.stroke, i % 2 ? 'up' : 'down')
        assert.equal(step.hold, mask[i] === '0')
        assert.deepEqual(
          step.notes.map((n) => n.string),
          i % 2 ? [1, 2, 3] : down,
        )
        assert.ok(step.notes.every((n) => shapes[name].includes(n)))
      }
    }
    assert.deepEqual(
      shapes[name].map((n) => n.string),
      down,
    )
  }
})

// 用独立的半音关系校验每个手形，避免仅用和弦库自己给出的组成音验证它自己。
test('54 个和弦的根音、三音、五音和扩展音正确', () => {
  const intervals = {
    '': [0, 4, 7],
    m: [0, 3, 7],
    7: [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10],
    sus2: [0, 2, 7],
    sus4: [0, 5, 7],
    add9: [0, 2, 4, 7],
  }
  const names = {
    C: 0,
    Db: 1,
    'C#': 1,
    D: 2,
    Eb: 3,
    E: 4,
    F: 5,
    'F#': 6,
    G: 7,
    Ab: 8,
    'G#': 8,
    A: 9,
    Bb: 10,
    B: 11,
  }
  const pc = (s) => names[s[0]] + (s[1] === '♯' ? 1 : s[1] === '♭' ? -1 : 0)
  assert.equal(chordNames.length, 54)
  for (const name of chordNames) {
    const info = catalog[name]
    const [, root, type] = /^([A-G][b#]?)(.*)$/.exec(name)
    assert.equal(info.rootId, names[root])
    assert.equal(info.rootName, root.replace('#', '♯').replace('b', '♭'))
    // 每个八度都要标出，不能只选当前手形的第一根发声弦。
    const roots = shapes[name].filter((n) => pitch(n).midi % 12 === names[root])
    assert.deepEqual(info.rootNotes, roots, name)
    assert.ok(roots.length > 0)
    assert.equal(pitch(shapes[name][0]).midi % 12, names[root])
    const tones = shapes[name].map((p) => (pitch(p).midi - names[root] + 12) % 12)
    // 开放 C7 按法没有五音，页面必须明确标出省略音。
    assert.deepEqual(new Set(tones), new Set(name === 'C7' ? [0, 4, 10] : intervals[type]), name)
    assert.deepEqual(
      info.omitted.map((t) => t.text),
      name === 'C7' ? ['G'] : [],
    )
    for (const p of shapes[name])
      assert.equal(pc(stringName(name, p)), pitch(p).midi % 12, name + ' 弦 ' + p.string)
  }
  for (const type of ['', 'm']) {
    assert.equal(
      new Set(
        Object.values(catalog)
          .filter((c) => c.type === type)
          .map((c) => c.rootId),
      ).size,
      12,
    )
  }
})
test('所有手形均在前五品，横按两端和中间的弦不存在冲突', () => {
  for (const name of chordNames) {
    const { notes, fingers } = catalog[name]
    assert.ok(notes[0].string >= 4)
    notes.forEach((p, n) => {
      assert.equal(p.string, notes.length - n)
      assert.ok(p.fret >= 0 && p.fret <= 5 && p.finger >= 0 && p.finger <= 4)
      assert.equal(!!p.fret, !!p.finger)
    })
    fingers.forEach((f) => {
      for (const p of notes) {
        if (p.finger === f.finger) assert.equal(p.fret, f.fret, name)
        if (p.string <= f.start && p.string >= f.end) assert.ok(p.fret >= f.fret, name)
      }
    })
  }
  assert.match(transitionHint('Am', 'F'), /食指横按 6–1 弦 1 品/)
  assert.ok(!transitionHint('F', 'Fmaj7').includes('食指不动'))
  assert.deepEqual(
    catalog.Dm7.fingers.filter((f) => f.barre).map((f) => [f.start, f.end]),
    [[2, 1]],
  )
})
test('常用和弦与搜索匹配，支持升降同音、大小七、中文和全角输入', () => {
  assert.equal(new Set(quickChords).size, 18)
  assert.equal(starters.length, 12)
  assert.ok(starters.every((c) => !catalog[c].barre))
  for (const name of chordNames) assert.equal(searchChords(name)[0], name)
  for (const [query, target] of [
    ['A#', 'Bb'],
    ['Ｂ♭', 'Bb'],
    ['f♯m', 'F#m'],
    ['Gbm', 'F#m'],
    ['CM7', 'Cmaj7'],
    ['cm7', 'Cm7'],
    [' Am ', 'Am'],
  ]) {
    assert.equal(searchChords(query)[0], target)
  }
  assert.equal(searchChords('大三和弦').length, 12)
  assert.equal(searchChords('小三和弦').length, 12)
  assert.equal(searchChords('Bm', starters).length, 0)
})
