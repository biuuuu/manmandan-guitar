import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import { defaultMix, grooves, grooveHints, makeGroove, ticksPerBeat } from '../../src/lib/groove.ts'

const drumDir = new URL('../../src/assets/drums/', import.meta.url)

test('九种伴奏风格覆盖 2/4、3/4、4/4 与 6/8，素材完整且响度合法', () => {
  const wavs = new Set(
    readdirSync(drumDir)
      .filter((name) => name.endsWith('.wav'))
      .map((name) => name.slice(0, -4)),
  )
  const used = new Set()
  assert.ok(grooves.includes(defaultMix.style))
  assert.ok(defaultMix.backingVolume >= 0 && defaultMix.backingVolume <= 100)
  assert.ok(defaultMix.guitarVolume >= 0 && defaultMix.guitarVolume <= 100)

  for (const style of grooves) {
    assert.ok(grooveHints[style]?.length > 0, `${style} 缺少说明文案`)
    for (const [beats, compound] of [
      [2, false],
      [3, false],
      [4, false],
      [2, true],
    ]) {
      const pattern = makeGroove(style, beats, compound)
      assert.equal(pattern.length, beats * ticksPerBeat)
      let hits = 0
      for (const slot of pattern) {
        for (const hit of slot) {
          hits++
          assert.ok(wavs.has(hit.drum), `${style} 引用了缺失的鼓声 ${hit.drum}`)
          assert.ok(
            Number.isFinite(hit.level) && hit.level > 0 && hit.level <= 1,
            `${style} ${hit.drum} level 越界: ${hit.level}`,
          )
          used.add(hit.drum)
        }
      }
      assert.ok(hits > 0, `${style} (${beats}, ${compound}) 不应为空`)
    }
  }
  assert.deepEqual(
    [...wavs].filter((name) => !used.has(name)),
    [],
    '存在未被任何伴奏风格使用的鼓声文件',
  )
})
