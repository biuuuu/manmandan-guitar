import assert from 'node:assert/strict'
import test from 'node:test'
import template from '../../src/data/scores/TEMPLATE.score.json' with { type: 'json' }
import { validateScoreDoc } from '../../src/data/scores/schema.ts'
import { arrange } from '../../src/lib/repertoire.ts'
import { measureBeatMap, measureRanges } from '../../src/lib/tablature.ts'

test('ScoreDoc v1 模板通过完整 Schema 与时值校验', () => {
  const doc = validateScoreDoc(template)
  assert.equal(doc.schemaVersion, 1)
  assert.equal(doc.layers[0].measures.length, 2)
})

test('弱起保留原拍号并从弱拍拍响，后续小节、歌词和循环边界按真实时长定位', () => {
  // 使用独立的两小节示例，验证弱起而不依赖任何实际曲谱。
  const score = structuredClone(template)
  score.layers[0].measures = [
    { beats: 2, unit: 4, pickupBeats: 1, events: [{ length: '4', notes: [], rest: true }] },
    {
      beats: 2,
      unit: 4,
      events: [{ length: '2', notes: [{ string: 6, fret: 3 }], chord: { name: 'G' } }],
    },
  ]
  score.vocalLyrics = [{ bar: 1, at: 0, text: '字' }]
  const doc = validateScoreDoc(score)
  const lesson = arrange(doc, 0)
  const ranges = measureRanges(lesson)
  assert.equal(lesson.beatsPerBar, 2)
  assert.deepEqual(lesson.barMeters.slice(0, 2), [2, 2])
  assert.deepEqual(ranges.slice(0, 2), [
    { start: 0, end: 24, beats: 1 },
    { start: 24, end: 72, beats: 2 },
  ])
  assert.deepEqual(measureBeatMap(lesson).slice(0, 3), [
    { beat: 1, beats: 2 },
    { beat: 0, beats: 2 },
    { beat: 1, beats: 2 },
  ])
  assert.equal(lesson.steps[24].chord, 'G')
  assert.equal(lesson.vocalLyrics[0].bar, 1)
  assert.equal(ranges[1].start, 24)
  const bad = structuredClone(score)
  bad.layers[0].measures[0].pickupBeats = 2
  assert.throws(() => validateScoreDoc(bad), /弱起拍数/)
  bad.layers[0].measures[0].pickupBeats = 1
  bad.vocalLyrics.push({ bar: 0, at: 24, text: '字' })
  assert.throws(() => validateScoreDoc(bad), /超出第 1 小节长度/)
})

test('ScoreDoc v1 能拒绝错误时值总和、非法休止音、倒置横按与越界歌词', () => {
  const badDuration = structuredClone(template)
  badDuration.layers[0].measures[0].events[0].length = '4'
  assert.throws(() => validateScoreDoc(badDuration), /应为 96 格/)

  const badRest = structuredClone(template)
  badRest.layers[0].measures[0].events.at(-1).notes = [{ string: 1, fret: 0 }]
  assert.throws(() => validateScoreDoc(badRest), /休止事件/)

  const badBarre = structuredClone(template)
  badBarre.layers[0].measures[1].events[0].chord.barre = { fret: 3, from: 1, to: 5 }
  assert.throws(() => validateScoreDoc(badBarre), /横按/)

  const badLyric = structuredClone(template)
  badLyric.vocalLyrics[0].at = 96
  assert.throws(() => validateScoreDoc(badLyric), /超出第 1 小节长度/)
})
