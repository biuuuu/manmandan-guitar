import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clickDrums, clickSounds, createClick } from '../../src/lib/click.ts'
import { defaultMetronome } from '../../src/lib/rhythm.ts'

const energy = (data) => data.reduce((sum, v) => sum + v * v, 0)
test('各音色起止平滑，重音强于正拍，细分音更轻且不盖住下一拍', () => {
  for (const rate of [44100, 48000, 96000]) {
    const voices = new Set()
    for (const sound of clickSounds) {
      const [accent, beat, sub] = ['accent', 'beat', 'sub'].map((kind) => createClick(rate, sound, kind))
      for (const note of [accent, beat, sub]) {
        assert.ok(note.every((v) => Number.isFinite(v) && Math.abs(v) < 0.85))
        assert.ok(note[0] === 0 && note.at(-1) === 0)
      }
      assert.ok(energy(accent) > energy(beat) * 1.2, sound)
      assert.ok(energy(beat) > energy(sub) * 2, sound)
      assert.ok(sub.length / rate < 60 / 240 / 4)
      voices.add(beat[100])
    }
    assert.equal(voices.size, clickSounds.length)
  }
})
test('单次打击采样参与节拍合成，原始采样不变，重拍、正拍和细分保持层次', () => {
  for (const [sound, drum] of Object.entries(clickDrums)) {
    // 项目内置的单声道 PCM 录音与伴奏共用，按原采样率验证截短和变速后的波形。
    const wav = readFileSync(new URL('../../src/assets/drums/' + drum + '.wav', import.meta.url))
    const rate = wav.readUInt32LE(24)
    const hit = Float32Array.from(
      { length: (wav.length - 44) / 2 },
      (_, i) => wav.readInt16LE(44 + 2 * i) / 32768,
    )
    const original = hit.slice()
    const [accent, beat, sub] = ['accent', 'beat', 'sub'].map((kind) => createClick(rate, sound, kind, hit))
    assert.deepEqual(hit, original)
    assert.notDeepEqual(beat, createClick(rate, sound, 'beat'))
    for (const note of [accent, beat, sub]) {
      assert.ok(note.every((v) => Number.isFinite(v) && Math.abs(v) < 0.85))
      assert.ok(note[0] === 0 && note.at(-1) === 0)
    }
    assert.ok(energy(accent) > energy(beat) * 1.2, sound)
    assert.ok(energy(beat) > energy(sub) * 2, sound)
  }
})
test('同样总音量下，默认电子正拍的能量高于原来的短促提示音', () => {
  const rate = 48000
  // 比较相同的 100 毫秒窗口，短音结束以后按静音计算。
  const old = Float32Array.from(
    { length: rate * 0.06 },
    (_, i) => 0.22 * Math.sin((2 * Math.PI * 980 * i) / rate) * Math.exp((-105 * i) / rate),
  )
  const current = createClick(rate, defaultMetronome.sound, 'beat')
  const db = 10 * Math.log10((energy(current) * (defaultMetronome.clickVolume / 100) ** 2) / energy(old))
  assert.ok(db > 6 && db < 11, '电平变化 ' + db.toFixed(1) + ' dB')
})
