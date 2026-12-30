import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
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
  assert.equal(defaultMix.enabled, true)
  assert.equal(defaultMix.style, '民谣木箱鼓')
  assert.equal(grooves.length, 9)
  const first = makeGroove(defaultMix.style, 4, false)[0]
  assert.deepEqual(
    first.map(({ drum }) => drum),
    ['box', 'shake'],
  )
  assert.ok(first[0].level > first[1].level, '沙锤不应盖过木箱鼓')
  assert.ok(defaultMix.backingVolume >= 0 && defaultMix.backingVolume <= 100)
  assert.ok(defaultMix.guitarVolume >= 0 && defaultMix.guitarVolume <= 100)

  const unique = new Set()
  for (const style of grooves) {
    unique.add(JSON.stringify(makeGroove(style, 4, false)))
    assert.ok(grooveHints[style]?.length > 0, `${style} 缺少说明文案`)
    for (const [beats, compound] of [
      [2, false],
      [3, false],
      [4, false],
      [2, true],
    ]) {
      const pattern = makeGroove(style, beats, compound)
      assert.equal(pattern.length, beats * ticksPerBeat)
      // 6/8 的敲击只落在每个大拍的三个八分音符上。
      if (compound) assert.ok(pattern.every((slot, i) => i % (ticksPerBeat / 3) === 0 || !slot.length))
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
  assert.equal(unique.size, grooves.length, '不同风格不能复用完全相同的节奏')
  assert.deepEqual(
    [...wavs].filter((name) => !used.has(name)),
    [],
    '存在未被任何伴奏风格使用的鼓声文件',
  )
})

test('实录鼓声均为独立可解码的单音，开头有声音且尾部平滑', () => {
  for (const drum of readdirSync(drumDir).filter((file) => file.endsWith('.wav'))) {
    const data = readFileSync(new URL(drum, drumDir))
    assert.equal(data.toString('ascii', 0, 4), 'RIFF')
    assert.equal(data.readUInt32LE(24), 32000)
    const audio = Array.from({ length: (data.length - 44) / 2 }, (_, i) =>
      Math.abs(data.readInt16LE(44 + i * 2)),
    )
    assert.ok(Math.max(...audio.slice(0, 640)) > 2000, drum)
    assert.ok(Math.max(...audio) < 32767 && audio.at(-1) === 0, drum)
  }
})
