import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultMetronome, meterGrid, pulseType, safeBpm, tapTempo } from '../../src/lib/rhythm.ts'

test('拍号按大拍计，分别区分正拍、重音和拍内细分', () => {
  const opts = { ...defaultMetronome, division: 2 }
  assert.deepEqual(meterGrid(opts), { beats: 4, parts: 2, total: 8 })
  assert.deepEqual(
    [0, 1, 2, 3, 8].map((i) => pulseType(i, opts)),
    ['accent', 'sub', 'beat', 'sub', 'accent'],
  )
  assert.equal(pulseType(6, { ...opts, meter: '3/4' }), 'accent')
  assert.equal(pulseType(4, { ...opts, meter: '2/4', accent: false }), 'beat')
  assert.deepEqual(meterGrid({ ...opts, meter: '6/8' }), { beats: 2, parts: 3, total: 6 })
})
test('点按测速按间隔平均，长时间停顿后重新计算', () => {
  assert.equal(tapTempo([], 0).bpm, null)
  assert.equal(tapTempo([0, 500, 1002], 1500).bpm, 120)
  assert.equal(tapTempo([0, 2000], 4000).bpm, 30)
  assert.equal(tapTempo([0, 1000], 3300).bpm, null)
  assert.equal(safeBpm(444), 240)
  assert.equal(safeBpm(29), 30)
})
