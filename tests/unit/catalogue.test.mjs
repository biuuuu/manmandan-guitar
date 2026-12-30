import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogue, defaultView, selectSongs } from '../../src/features/library/catalogue.ts'
import { songs } from '../../src/data/scores/index.ts'

const find = (patch, recent = [], saved = []) => selectSongs({ ...defaultView, ...patch }, recent, saved)
const ids = (groups) => groups.flat().map((e) => e.song.id)

test('同曲的不同谱按歌手合并，筛选和收藏仍以版本为单位', () => {
  const group = find({ query: '一次就好' })
  assert.equal(group.length, 1)
  assert.deepEqual(ids(group), ['yici-jiuhao', 'yici-jiuhao-strum'])
  assert.deepEqual(ids(find({ collection: '收藏' }, [], ['yici-jiuhao-strum'])), ['yici-jiuhao-strum'])
  assert.deepEqual(ids(find({ query: '杨宗纬  弹唱' })), ['yici-jiuhao-strum'])
  assert.deepEqual(ids(find({ query: '一次就好', noCapo: true })), ['yici-jiuhao'])
  assert.deepEqual(ids(find({ query: '美丽的神话', difficulty: '入门' })), ['local-beautiful-myth-beginner'])
  assert.deepEqual(ids(find({ query: '胡广生', style: '可练单音' })), ['huguangsheng'])
})
test('搜索支持作者、技法、速度，筛选可叠加', () => {
  assert.ok(ids(find({ query: '周深 64 bpm' })).includes('dayu'))
  assert.ok(ids(find({ query: '毛不易', style: '弹唱' })).includes('xiangwozheyangderen'))
  assert.ok(ids(find({ query: '扫弦' })).includes('breakup'))
  assert.deepEqual(ids(find({ query: '杨宗纬', style: '弹唱', noCapo: true })), [])
  assert.equal(ids(find({})).length, songs.length)
})
test('排序不改变现有练习记录的索引，最近练习忽略失效记录并保留版本次序', () => {
  const recent = ['yici-jiuhao-strum', 'missing', 'dayu', 'yici-jiuhao']
  assert.deepEqual(ids(find({ collection: '最近练习', newest: true }, recent)), [
    'yici-jiuhao-strum',
    'yici-jiuhao',
    'dayu',
  ])
  const latest = find({ newest: true }).flat()
  assert.equal(latest[0].song.id, songs.at(-1).id)
  for (const item of latest) assert.equal(item.song, songs[item.index])
  assert.equal(catalogue[0].song, songs[0])
})
