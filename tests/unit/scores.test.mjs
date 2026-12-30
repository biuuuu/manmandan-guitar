import assert from 'node:assert/strict'
import test from 'node:test'
import { songs } from '../../src/data/scores/index.ts'
import { arrange } from '../../src/lib/repertoire.ts'

test('统一曲库（含 JSON 原谱）ID 唯一，全部层级均可正常排谱且弦品合法', () => {
  const ids = new Set()
  assert.ok(songs.length >= 8, `曲库数量异常: ${songs.length}`)
  for (const song of songs) {
    assert.ok(song.id && song.name, '曲谱缺少 id 或 name')
    assert.ok(!ids.has(song.id), `重复的曲谱 id: ${song.id}`)
    ids.add(song.id)
    assert.ok(song.bpm >= 30 && song.bpm <= 240, `${song.id} bpm 越界: ${song.bpm}`)

    const layerCount = song.score ? (song.scoreLayers?.length ?? 1) : 3
    for (let layer = 0; layer < layerCount; layer++) {
      const lesson = arrange(song, layer)
      assert.ok(lesson.steps.length > 0, `${song.id} layer ${layer} steps 不应为空`)
      for (const step of lesson.steps) {
        if (step.rest || step.hold) continue
        for (const pos of step.notes) {
          assert.ok(pos.string >= 1 && pos.string <= 6, `${song.id} 非法弦号: ${pos.string}`)
          assert.ok(pos.fret >= 0 && pos.fret <= 24, `${song.id} 非法品位: ${pos.fret}`)
        }
      }
    }
  }
  assert.ok(ids.has('local-beautiful-myth'))
  assert.ok(ids.has('local-beautiful-myth-beginner'))
})
