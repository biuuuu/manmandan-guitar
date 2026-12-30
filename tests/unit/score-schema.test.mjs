import assert from 'node:assert/strict'
import test from 'node:test'
import template from '../../src/data/scores/TEMPLATE.score.json' with { type: 'json' }
import { validateScoreDoc } from '../../src/data/scores/schema.ts'

test('ScoreDoc v1 模板通过完整 Schema 与时值校验', () => {
  const doc = validateScoreDoc(template)
  assert.equal(doc.schemaVersion, 1)
  assert.equal(doc.layers[0].measures.length, 2)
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
