import { z } from 'zod'
import { scoreLengths } from '../../lib/tablature.ts'

const writtenLengthValues = ['1', '2', '4', '8', '16', '32', 'd2', 'd4', 'd8', 't8', 't4'] as const
const techniqueValues = ['arp', 'strum', 'slide', 'hammer', 'pull', 'roll'] as const

const positionSchema = z
  .object({
    string: z.number().int().min(1).max(6),
    fret: z.number().int().min(0).max(24),
    finger: z.number().int().min(0).max(4).optional(),
    unknownFret: z.literal(true).optional(),
    harmonic: z.literal('natural').optional(),
  })
  .refine((p) => !p.unknownFret || (p.fret === 0 && p.finger === undefined), {
    message: '品位未知的拨弦只能用 0 作占位，且不能指定按弦手指',
  })
  .refine((p) => !p.harmonic || (p.fret === 12 && !p.unknownFret && p.finger === undefined), {
    message: '自然泛音目前仅支持轻触变调夹上方第 12 品，不能指定按弦指号',
  })

const chordBarreSchema = z
  .object({
    fret: z.number().int().min(1).max(24),
    from: z.number().int().min(1).max(6),
    to: z.number().int().min(1).max(6),
  })
  .refine((b) => b.from >= b.to, { message: '横按 from 弦号应大于等于 to 弦号（如 5→1）' })

const chordMarkSchema = z.object({
  name: z.string().min(1),
  shape: z
    .string()
    .regex(/^[0-9xX]{6}$/, 'chord.shape 必须是 6 位字符（6→1 弦，含 0-9 或 x）')
    .optional(),
  barre: chordBarreSchema.optional(),
})

const scoreEventSchema = z
  .object({
    length: z.enum(writtenLengthValues),
    notes: z.array(positionSchema),
    rest: z.boolean().optional(),
    hold: z.boolean().optional(),
    chord: chordMarkSchema.optional(),
    kept: z.array(positionSchema).optional(),
    technique: z.enum(techniqueValues).optional(),
    stroke: z.enum(['down', 'up']).optional(),
    staccato: z.boolean().optional(),
    lyric: z.string().optional(),
    fermata: z.boolean().optional(),
  })
  .superRefine((ev, ctx) => {
    if (ev.rest && ev.notes.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['notes'], message: '休止事件的 notes 必须为空数组 []' })
    }
    if (!ev.rest && ev.notes.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['notes'], message: '非休止事件至少需要一个音符' })
    }
    if (ev.rest && ev.staccato) {
      ctx.addIssue({ code: 'custom', path: ['staccato'], message: '休止事件不能标记断音' })
    }
  })

const scoreMeasureSchema = z
  .object({
    beats: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]),
    unit: z.union([z.literal(4), z.literal(8)]).default(4),
    pickupBeats: z.number().int().min(1).max(5).optional(),
    section: z.string().optional(),
    events: z.array(scoreEventSchema).min(1),
  })
  .superRefine((m, ctx) => {
    if (m.pickupBeats !== undefined && (m.pickupBeats >= m.beats || m.unit !== 4 || m.beats === 6)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pickupBeats'],
        message: '弱起拍数须小于拍号，且当前仅支持四分音符拍号',
      })
    }
    const actualBeats = m.pickupBeats ?? m.beats
    const expected = m.unit === 8 ? actualBeats * 12 : actualBeats * 24
    const actual = m.events.reduce((sum, ev) => sum + scoreLengths[ev.length], 0)
    if (actual !== expected) {
      ctx.addIssue({
        code: 'custom',
        path: ['events'],
        message: `小节时值总和应为 ${expected} 格（${m.beats}/${m.unit}），实际为 ${actual} 格`,
      })
    }
  })

const scoreLayerSchema = z.object({
  label: z.string().min(1),
  tip: z.string().min(1),
  measures: z.array(scoreMeasureSchema).min(1),
})

const vocalLyricSchema = z.object({
  bar: z.number().int().min(0),
  at: z.number().finite().min(0),
  text: z.string().min(1),
})

export const scoreDocSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'id 仅支持小写字母、数字和连字符'),
    meta: z.object({
      title: z.string().min(1),
      source: z.string().min(1),
      summary: z.string().min(1),
      description: z.string().min(1),
      subtitle: z.string().optional(),
      artist: z.string().optional(),
      tags: z.array(z.string().min(1)).optional(),
      difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
    }),
    playback: z.object({
      bpm: z.number().finite().min(30).max(240),
      capo: z.number().int().min(0).max(12).optional(),
      capoNote: z.string().optional(),
      tuning: z.tuple([z.string(), z.string(), z.string(), z.string(), z.string(), z.string()]).optional(),
      defaultLayer: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
    }),
    layers: z.array(scoreLayerSchema).min(1).max(3),
    vocalLyrics: z.array(vocalLyricSchema).optional(),
    twoBarsPerRow: z.boolean().optional(),
  })
  .superRefine((doc, ctx) => {
    const defaultLayer = doc.playback.defaultLayer ?? 0
    if (defaultLayer >= doc.layers.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['playback', 'defaultLayer'],
        message: `defaultLayer (${defaultLayer}) 超出 layers 数量 (${doc.layers.length})`,
      })
    }
    const base = doc.layers[0].measures
    doc.layers.forEach((layer, li) =>
      layer.measures.forEach((m, mi) => {
        if (mi !== 0 && m.pickupBeats !== undefined)
          ctx.addIssue({
            code: 'custom',
            path: ['layers', li, 'measures', mi, 'pickupBeats'],
            message: '弱起只支持第一小节',
          })
      }),
    )
    for (let li = 1; li < doc.layers.length; li++) {
      const target = doc.layers[li].measures
      if (target.length !== base.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['layers', li, 'measures'],
          message: `第 ${li + 1} 层小节数 (${target.length}) 与第 1 层 (${base.length}) 不一致`,
        })
        continue
      }
      target.forEach((m, mi) => {
        if (
          m.beats !== base[mi].beats ||
          m.unit !== base[mi].unit ||
          m.pickupBeats !== base[mi].pickupBeats
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['layers', li, 'measures', mi],
            message: `第 ${li + 1} 层第 ${mi + 1} 小节拍号 (${m.beats}/${m.unit}) 与第 1 层 (${base[mi].beats}/${base[mi].unit}) 不一致`,
          })
        }
      })
    }
    doc.vocalLyrics?.forEach((v, vi) => {
      if (v.bar >= base.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['vocalLyrics', vi, 'bar'],
          message: `vocalLyrics 第 ${vi + 1} 条 bar (${v.bar}) 越界（共 ${base.length} 小节）`,
        })
        return
      }
      const m = base[v.bar]
      const maxTicks = m.unit === 8 ? (m.pickupBeats ?? m.beats) * 12 : (m.pickupBeats ?? m.beats) * 24
      if (v.at >= maxTicks) {
        ctx.addIssue({
          code: 'custom',
          path: ['vocalLyrics', vi, 'at'],
          message: `vocalLyrics 第 ${vi + 1} 条 at (${v.at}) 超出第 ${v.bar + 1} 小节长度 (${maxTicks} 格)`,
        })
      }
    })
  })

export type ScoreDoc = z.infer<typeof scoreDocSchema>

export function validateScoreDoc(input: unknown): ScoreDoc {
  return scoreDocSchema.parse(input)
}
