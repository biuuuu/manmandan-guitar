import assert from 'node:assert/strict'
import test from 'node:test'
import { songs } from '../../src/data/scores/index.ts'
import { validateScoreDoc } from '../../src/data/scores/schema.ts'
import { arrange } from '../../src/lib/repertoire.ts'

test('统一曲库全部 8 首曲谱严格符合 ScoreDoc v1 Schema，ID 唯一且可正常排谱', () => {
  const ids = new Set()
  assert.ok(songs.length >= 8, `曲库数量异常: ${songs.length}`)
  for (const song of songs) {
    const doc = validateScoreDoc(song)
    assert.ok(!ids.has(doc.id), `重复的曲谱 id: ${doc.id}`)
    ids.add(doc.id)

    for (let layer = 0; layer < doc.layers.length; layer++) {
      const lesson = arrange(doc, layer)
      assert.ok(lesson.steps.length > 0, `${doc.id} layer ${layer} steps 不应为空`)
      for (const step of lesson.steps) {
        if (step.rest || step.hold) continue
        for (const pos of step.notes) {
          assert.ok(pos.string >= 1 && pos.string <= 6, `${doc.id} 非法弦号: ${pos.string}`)
          assert.ok(pos.fret >= 0 && pos.fret <= 24, `${doc.id} 非法品位: ${pos.fret}`)
        }
      }
    }
  }
  assert.ok(ids.has('local-beautiful-myth'))
  assert.ok(ids.has('local-beautiful-myth-beginner'))
})
