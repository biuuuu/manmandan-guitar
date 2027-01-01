import test from 'node:test'
import assert from 'node:assert/strict'
import { repeatedMiss } from '../../src/lib/listening.ts'

test('单练建议只统计有消音间隔的稳定错音，长音或音高抖动不会重复计数', () => {
  const listen = repeatedMiss()
  const read = (hz) => listen({ hz, level: hz ? 0.2 : 0 }, 440)
  const quiet = () => {
    read(0)
    read(0)
  }
  for (let i = 0; i < 20; i++) assert.equal(read(440), false)
  quiet()
  for (let i = 0; i < 30; i++) assert.equal(read(i % 2 ? 310 : 380), false)
  quiet()
  for (let i = 0; i < 50; i++) assert.equal(read(390), false)
  read(0)
  for (let i = 0; i < 4; i++) assert.equal(read(390), false)
  quiet()
  for (let i = 0; i < 5; i++) assert.equal(read(390), false)
  quiet()
  assert.deepEqual([read(390), read(390), read(390), read(390)], [false, false, true, false])
})
