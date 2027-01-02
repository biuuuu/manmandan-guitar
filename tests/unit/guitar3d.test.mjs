import assert from 'node:assert/strict'
import test from 'node:test'
import { fingering, fretX, keyFor, pressX, studies } from '../../src/features/guitar3d/plan.ts'
import { Scene } from 'three'
import { createResonance } from '../../src/features/guitar3d/resonance.ts'
import {
  blendRig,
  leftHand,
  rightHand,
  stringStrike,
  slideTrail,
} from '../../src/features/guitar3d/motion.ts'
import { bodyRim, boardEnd } from '../../src/features/guitar3d/instrument.ts'
import { shapes, lessons } from '../../src/lib/music.ts'
import { arrange, strumLesson, drills } from '../../src/lib/repertoire.ts'
import { songs } from '../../src/data/scores/index.ts'

const posesFor = (name) => fingering(studies[name].steps).poses
const moment = (pose, next, phase = 0) => ({ pose, next, phase, duration: 1, seconds: phase, playing: true })
test('圆缺角只给高音弦一侧让位，内壁连续，指板托住第 20 品', () => {
  const { edge, inner } = bodyRim()
  // 用水平截线检查琴颈两侧的琴肩，防止缺角被镜像到低音弦侧。
  function shoulder(y) {
    const xs = []
    for (const [i, p] of edge.entries()) {
      const q = edge[(i + 1) % edge.length]
      if (p.y > y !== q.y > y) xs.push(p.x + ((y - p.y) * (q.x - p.x)) / (q.y - p.y))
    }
    return Math.max(...xs)
  }
  assert.ok(shoulder(-64) < fretX(17))
  assert.ok(shoulder(64) > shoulder(-64) + 30)
  assert.ok(shoulder(-105) > shoulder(-64) + 40)
  for (const [i, p] of edge.entries()) {
    const next = (i + 1) % edge.length
    const tangent = edge[next].clone().sub(p)
    assert.ok(Math.abs(inner[i].distanceTo(p) - 4) < 1e-6)
    assert.ok(tangent.cross(inner[i].clone().sub(p)) > 0)
    assert.ok(tangent.dot(inner[next].clone().sub(inner[i])) > 0)
  }
  assert.ok(boardEnd < fretX(20) && boardEnd > -460)
})

test('延音格合并，空挥单独移动，有品位未明的音不虚构左手落点', () => {
  const first = { notes: [{ string: 1, fret: 1 }] }
  const { poses, byTick } = fingering([
    first,
    { ...first, hold: true },
    { notes: [{ string: 2, fret: 0, unknownFret: true }] },
  ])
  assert.equal(poses.length, 2)
  assert.equal(byTick[0], byTick[1])
  assert.equal(poses[1].partial, true)
  assert.deepEqual(poses[1].fingers, [])
  const sweep = fingering(strumLesson('C', '只扫正拍').steps).poses
  assert.equal(sweep.length, 8)
  assert.equal(sweep[1].plucks.length, 0)
  assert.equal(sweep[1].fingers.length, 3)
  assert.equal(rightHand(moment(sweep[1], sweep[2])).tips.length, 0)
  assert.deepEqual(
    fingering(strumLesson('C', '上下交替').steps).poses[1].plucks.map((p) => p.string),
    [1, 2, 3],
  )
})
test('标准和弦横按只用一根食指，Fmaj7 的旋律音保留三指，换和弦保留相同落点', () => {
  const [f] = posesFor('大横按')
  assert.equal(f.fingers.length, 4)
  assert.ok(f.fingers.some((p) => p.finger === 1 && p.to === 1 && p.string === 6))
  assert.equal(posesFor('按弦与留指')[1].fingers.filter((f) => !f.active).length, 3)
  const [c, am] = posesFor('和弦转换')
  const a = leftHand(moment(c, am), 0),
    b = leftHand(moment(c, am, 0.899), 0)
  for (const i of [1, 2]) assert.ok(a.rig.digits[i][3].distanceTo(b.rig.digits[i][3]) < 0.001)
  assert.ok(a.rig.digits[3][3].distanceTo(b.rig.digits[3][3]) > 5)
})
test('Fmaj7 加小指时无名指留在原位，两指的末节在同品错开', () => {
  const [hold, add] = posesFor('按弦与留指')
  const a = leftHand(moment(hold, add), 0).rig
  const b = leftHand(moment(add, hold), 0).rig
  assert.ok(a.digits[3][3].distanceTo(b.digits[3][3]) < 0.001)
  // 小指指腹与无名指末节最靠近，检查骨段而不只比较两个指尖。
  const [, , joint, end] = b.digits[3]
  const toTip = end.clone().sub(joint)
  const offset = b.digits[4][3].clone().sub(joint)
  const t = Math.min(1, Math.max(0, offset.dot(toTip) / toTip.lengthSq()))
  assert.ok(joint.clone().lerp(end, t).distanceTo(b.digits[4][3]) > 11)
})
test('击勾弦只拨一次，预按低品，滑音指尖保持贴弦，泛音轻触品丝，品距受变调夹影响', () => {
  const a = posesFor('击弦与勾弦')
  assert.deepEqual(
    a.map((p) => p.plucks.length),
    [1, 0, 0],
  )
  assert.equal(a[1].fingers.length, 2)
  assert.equal(a[2].link, 'pull')
  const [x, y] = posesFor('滑音')
  const slide = leftHand(moment(x, y, 0.86), 2)
  assert.ok(slide.stops[0].x < pressX(x.fingers[0], 2) && slide.stops[0].x > pressX(y.fingers[0], 2))
  assert.equal(slide.rig.digits[2][3].z, 7.8)
  assert.equal(pressX(posesFor('自然泛音')[0].fingers[0], 2), fretX(14))
  assert.ok(pressX(x.fingers[0], 2) < pressX(x.fingers[0], 0))
})
test('手动指号按坐标生效，不改动原谱，分解与同时拨弦分配不同右手指', () => {
  const p = { string: 2, fret: 2 }
  const steps = [{ notes: [p] }]
  const result = fingering(steps, { [keyFor(0, p)]: 3 })
  assert.equal(result.poses[0].fingers[0].finger, 3)
  assert.equal(p.finger, undefined)
  assert.equal(
    posesFor('分解和弦')
      .map((p) => p.plucks[0].code)
      .join(''),
    'pimiaipi',
  )
  const a = posesFor('同时拨弦')[0]
  assert.deepEqual(
    a.plucks.map((p) => p.code),
    ['p', 'm'],
  )
})
test('全部曲谱和和弦生成有限坐标，每格可定位到相应的手形，且不会改写参考数据', () => {
  const lessonsToCheck = [
    ...lessons,
    ...drills,
    ...Object.keys(shapes).map((chord) => ({ steps: [{ chord, notes: shapes[chord] }] })),
    ...songs.flatMap((song) => song.layers.map((_, i) => arrange(song, i))),
  ]
  for (const { id, steps, capo = 0, barBeats } of lessonsToCheck) {
    const original = JSON.stringify(steps)
    const { poses, byTick } = fingering(steps, {}, !!barBeats)
    assert.equal(byTick.length, steps.length, id)
    for (const [i, p] of poses.entries()) {
      assert.equal(byTick[p.end - 1], p)
      assert.equal(new Set(p.fingers.map((f) => f.finger)).size, p.fingers.length, id)
      for (const phase of [0, 0.84]) {
        const frame = moment(p, poses[i + 1], phase)
        for (const { rig } of [leftHand(frame, capo), rightHand(frame)]) {
          assert.ok(
            rig.digits.flat().every((p) => Number.isFinite(p.length())),
            id + ' 第 ' + i + ' 个动作',
          )
        }
      }
    }
    assert.equal(original, JSON.stringify(steps), id)
  }
})
test('每种技巧从当前手势连续过渡到下一个手势，循环末尾也一致', () => {
  for (const name of Object.keys(studies)) {
    const poses = posesFor(name)
    for (const [i, p] of poses.entries()) {
      const next = poses[(i + 1) % poses.length]
      for (const rigFor of [leftHand, rightHand]) {
        const end = rigFor(moment(p, next, 1), 0).rig
        const start = rigFor(moment(next, poses[(i + 2) % poses.length]), 0).rig
        const worst = Math.max(...end.digits.flat().map((p, i) => p.distanceTo(start.digits.flat()[i])))
        assert.ok(worst < 0.01, name + ' ' + i + ' ' + rigFor.name + ' ' + worst)
      }
    }
  }
})

test('常用和弦和技巧示范里相邻指尖保持间距，三指同品也不重合', () => {
  const checkTips = (rig, name) => {
    const tips = rig.digits.map((joints) => joints[3])
    for (const [i, tip] of tips.entries())
      for (const other of tips.slice(0, i)) assert.ok(tip.distanceTo(other) > 11, name)
  }
  for (const [chord, notes] of Object.entries(shapes)) {
    const {
      poses: [pose],
    } = fingering([{ chord, notes }])
    checkTips(leftHand(moment(pose, pose), 0).rig, chord)
  }
  for (const [name, study] of Object.entries(studies)) {
    const poses = posesFor(name)
    for (const [i, p] of poses.entries())
      for (let frame = 0; frame < 60; frame++) {
        const current = moment(p, poses[(i + 1) % poses.length], frame / 60)
        checkTips((study.right ? rightHand : leftHand)(current, 0).rig, name)
      }
  }
})

test('双音滑行时两指都贴弦，右手只拨同拍新加入的弦', () => {
  const pair = (fret) => [
    { string: 2, fret, finger: 1 },
    { string: 3, fret: fret + 1, finger: 2 },
  ]
  const {
    poses: [a, b],
  } = fingering([{ notes: pair(2), technique: 'slide' }, { notes: [...pair(4), { string: 5, fret: 0 }] }])
  assert.deepEqual(
    b.plucks.map((p) => p.string),
    [5],
  )
  const mid = leftHand(moment(a, b, 0.86), 0)
  for (const i of [1, 2]) {
    const tip = mid.rig.digits[i][3]
    assert.equal(tip.z, 7.8)
    assert.ok(
      tip.x <
        pressX(
          a.fingers.find((f) => f.finger === i),
          0,
        ),
    )
    assert.ok(
      tip.x >
        pressX(
          b.fingers.find((f) => f.finger === i),
          0,
        ),
    )
  }
})

test('休止时右手保持放松，单独拨低音不会带动其他手指收指', () => {
  const [rest] = fingering([{ notes: [], rest: true }]).poses
  const relaxed = rightHand(moment(rest, rest)).rig.digits
  for (const phase of [0.05, 0.12, 0.4, 0.9]) {
    const { rig, tips } = rightHand(moment(rest, rest, phase))
    assert.deepEqual(tips, [])
    for (const [i, joint] of rig.digits.flat().entries())
      assert.ok(joint.distanceTo(relaxed.flat()[i]) < 0.01)
  }
  const [bass] = posesFor('分解和弦')
  const { rig, tips } = rightHand(moment(bass, bass, 0.12))
  assert.deepEqual(
    tips.map((t) => t.code),
    ['p'],
  )
  for (const i of [1, 2, 3]) assert.ok(rig.digits[i][3].distanceTo(relaxed[i][3]) < 0.01)
})

test('右手拨弦与回位时保持指骨长度，末节不反折，小指始终离弦', () => {
  // 逐帧覆盖收指峰值和换动作的过渡段，仅检查起止帧会漏掉中间的翻折。
  const lengths = [
    [39, 23, 16],
    [43, 26, 17],
    [40, 24, 16],
    [33, 19, 14],
  ]
  for (const name of Object.keys(studies)) {
    const poses = posesFor(name)
    for (const [i, pose] of poses.entries()) {
      const next = poses[(i + 1) % poses.length]
      for (let frame = 0; frame < 60; frame++) {
        const { rig } = rightHand(moment(pose, next, frame / 60))
        const at = name + ' 第 ' + i + ' 步，第 ' + frame + ' 帧'
        assert.ok(rig.digits[4][3].z > 12, at)
        for (const [k, points] of rig.digits.slice(1).entries()) {
          const bones = points.slice(1).map((p, j) => p.clone().sub(points[j]))
          for (const [j, bone] of bones.entries())
            assert.ok(Math.abs(bone.length() - lengths[k][j]) < 0.01, at)
          const [a, b, c] = bones
          assert.ok(b.angleTo(c) < Math.PI * 0.4, at)
          assert.ok(a.clone().cross(b).dot(b.clone().cross(c)) >= 0, at)
        }
      }
    }
  }
})

test('C 和弦放开二弦时，拇指贴住颈背，换把和横按不拉伸左手指骨', () => {
  const [open] = fingering([{ chord: 'C', notes: [{ string: 2, fret: 0 }] }]).poses
  const left = leftHand(moment(open, open), 0)
  const tip = left.rig.digits[0][3]
  // 琴颈背弧中心约在 -24 mm，预留约 7 mm 的指腹厚度。
  assert.ok(Math.abs(tip.z + 31) < 1 && Math.abs(tip.y) < 5)
  assert.deepEqual(left.stops.map((s) => s.finger).sort(), [2, 3])
  const lengths = [
    [34, 25, 20],
    [39, 23, 16],
    [43, 26, 17],
    [40, 24, 16],
    [33, 19, 14],
  ]
  const check = (rig) => {
    for (const [i, digit] of rig.digits.entries()) {
      for (let j = 0; j < 3; j++)
        assert.ok(Math.abs(digit[j].distanceTo(digit[j + 1]) - lengths[i][j]) < 0.01)
    }
  }
  for (const name of ['按弦与留指', '小横按', '大横按', '滑音', '和弦转换', '换把']) {
    const poses = posesFor(name)
    for (const [i, p] of poses.entries()) {
      for (let frame = 0; frame <= 40; frame++) {
        const { rig } = leftHand(moment(p, poses[(i + 1) % poses.length], frame / 40), 0)
        check(rig)
      }
    }
  }
  // 从低品直接点到琴身接合处，拇指必须绕开琴颈，不能穿过指板。
  const [high] = fingering([{ notes: [{ string: 1, fret: 17, finger: 3 }] }]).poses
  for (let frame = 0; frame <= 60; frame++) {
    const { rig } = leftHand(moment(high, high), 0)
    blendRig(left.rig, rig, frame / 60, 'left')
    check(rig)
    const pad = rig.digits[0][3]
    assert.ok(Math.hypot(pad.y, pad.z + 7) > 23)
    if (frame === 60) assert.ok(pad.y < -34)
  }
})

test('弹奏特效跟随实际过弦顺序，轮指分三次，击勾弦不在右手重复闪光', () => {
  const [down, up] = posesFor('上下扫弦')
  assert.ok(stringStrike(moment(down, up), 6).age === 0)
  assert.ok(stringStrike(moment(down, up), 1).age < 0)
  assert.ok(stringStrike(moment(up, down), 1).age === 0)
  assert.equal(stringStrike(moment(up, down), 6), undefined)
  const [arp] = posesFor('琶音')
  for (const [i, { string }] of arp.plucks.entries()) {
    const t = arp.gap * i
    assert.equal(stringStrike(moment(arp, arp, t), string).age, 0)
  }
  const [tremolo] = posesFor('轮指')
  const points = [0, 1 / 3, 2 / 3].map((t) => stringStrike(moment(tremolo, tremolo, t), 1))
  assert.equal(new Set(points.map((p) => p.pickX)).size, 3)
  assert.ok(points.every((p) => p.age === 0))
  const [first, hammer, pull] = posesFor('击弦与勾弦')
  assert.ok(stringStrike(moment(first, hammer), 2).pickX)
  assert.equal(stringStrike(moment(hammer, pull), 2).pickX, undefined)
  assert.equal(stringStrike(moment(pull), 2).pickX, undefined)
  for (const step of [
    { rest: true },
    { hold: true, stroke: 'up' },
    { notes: [{ string: 3, fret: 0, unknownFret: true }] },
  ]) {
    const [pose] = fingering([{ notes: [{ string: 3, fret: 0 }], ...step }]).poses
    assert.equal(stringStrike(moment(pose), 3), undefined)
  }
})

test('双弦滑音上行和下行各有两条轨迹，跨拍落稳后淡出，变调夹不影响对齐', () => {
  const poses = posesFor('双弦滑音')
  for (const capo of [0, 3])
    for (const [i, pose] of poses.slice(0, 2).entries()) {
      const next = poses[i + 1]
      const start = leftHand(moment(pose, next), capo)
      const mid = moment(pose, next, 0.85)
      const stops = leftHand(mid, capo).stops
      assert.equal(stops.length, 2)
      for (const { first, x } of stops) {
        const from = start.stops.find((p) => p.first === first).x
        assert.deepEqual(slideTrail(mid, first, capo, x), { from, power: 1 })
        assert.equal(Math.sign(x - from), i ? 1 : -1)
        const landed = leftHand(moment(next), capo).stops.find((p) => p.first === first).x
        const tail = slideTrail(moment(next, undefined, 0.12), first, capo, landed)
        assert.equal(tail.from, from)
        assert.ok(tail.power > 0 && tail.power < 1)
        assert.equal(slideTrail(moment(next, undefined, 0.4), first, capo, landed), undefined)
      }
    }
})

test('特效网格复用，跳谱、休止与关闭时不残留上一拍的光', () => {
  const scene = new Scene()
  const lights = createResonance(scene)
  const mesh = scene.getObjectByName('string-resonance')
  const [a, b, c] = posesFor('按弦与留指')
  const line = new Float32Array([-32, -11, 1.5, -40, -11, 1.6])
  const emit = () => {
    lights.begin(moment(a, b, 0.12), -40)
    lights.pulse(2, line, 0.12, -530, false, false)
    lights.flush()
    assert.equal(mesh.visible, true)
    const { geometry } = mesh
    assert.ok(geometry.drawRange.count > 0 && geometry.drawRange.count <= geometry.index.count)
    assert.ok(geometry.attributes.position.array.every(Number.isFinite))
  }
  const [rest] = fingering([{ notes: [], rest: true }]).poses
  for (const frame of [undefined, moment(c), moment(rest)]) {
    emit()
    lights.begin(frame, -40)
    lights.flush()
    assert.equal(mesh.visible, false)
  }
  assert.equal(scene.children.length, 1)
})
