import { z } from 'zod'
import type { Display } from '../components/Board'
import { blankClip, type Clip } from '../features/clips/clipModel'
import { chordModes, initialStudy } from '../features/workshop/workshopModel'
import { defaults, type Prefs } from '../hooks/player'
import { lessons, shapes, type ShapeName } from '../lib/music'
import { tabDensities, tabPageSizes, type TabStyle } from '../lib/notation'
import { strumPatterns, type StrumPattern } from '../lib/repertoire'
import { grooves, defaultMix, type Mix } from '../lib/groove'
import { clickSounds } from '../lib/click'
import { defaultMetronome, signatures, type MetronomeSettings } from '../lib/rhythm'
import { directions, initialSinging, modes, prompts, ranges } from '../lib/solfege'

export const fmt = (v: number) => String(v).padStart(2, '0')
export const day = () => new Date().toDateString()

export type Saved = {
  study: typeof initialStudy
  singing: typeof initialSinging
  index: number
  done: string[]
  mode: Display
  times: Record<string, number>
  prefs: Prefs
  mix: Mix
  metronome: MetronomeSettings
  tempos: Record<string, number>
  clips: Clip[]
  clipIndex: number
}

export const STORAGE_KEY = 'manmandan:practice:v1'

export const initial: Saved = {
  study: initialStudy,
  singing: initialSinging,
  index: 0,
  done: [],
  mode: '指法',
  times: {},
  prefs: defaults,
  mix: defaultMix,
  metronome: defaultMetronome,
  tempos: {},
  clips: [blankClip(1)],
  clipIndex: 0,
}

const isShapeName = (value: unknown): value is ShapeName =>
  typeof value === 'string' && Object.hasOwn(shapes, value)

const shapeNameSchema = z.custom<ShapeName>(isShapeName)

const positionSchema = z.object({
  string: z.number().int().min(1).max(6),
  fret: z.number().int().min(0).max(5),
  finger: z.number().int().min(1).max(4).optional(),
})

const stepSchema = z.object({
  notes: z.array(positionSchema),
  chord: shapeNameSchema.optional(),
  hold: z.boolean().optional(),
  kept: z.array(positionSchema).optional(),
  startNote: positionSchema.optional(),
  stroke: z.enum(['down', 'up']).optional(),
})

const clipSchema = z.object({
  id: z.string(),
  title: z.string(),
  division: z.union([z.literal(1), z.literal(2)]),
  steps: z.array(stepSchema),
})

const displaySchema = z.enum(['指法', '音名', '唱名', '简谱'])
const tabStyleSchema = z.enum(['入门', '进阶', '和弦 × 谱']) satisfies z.ZodType<TabStyle>
const strumPatternKeys = Object.keys(strumPatterns) as [StrumPattern, ...StrumPattern[]]

const prefsSchema = z.object({
  tabStyle: tabStyleSchema.catch(defaults.tabStyle),
  tabCounts: z.boolean().catch(defaults.tabCounts),
  tabPageSize: z.literal(tabPageSizes).catch(defaults.tabPageSize),
  tabDensity: z.enum(tabDensities).catch(defaults.tabDensity),
  loop: z.boolean().catch(defaults.loop),
  click: z.boolean().catch(defaults.click),
  lead: z.boolean().catch(defaults.lead),
  muteNotes: z.boolean().catch(defaults.muteNotes),
  realGuitar: z.boolean().catch(defaults.realGuitar),
  volume: z.number().finite().min(0).max(100).catch(defaults.volume),
})

const mixSchema = z.object({
  enabled: z.boolean().catch(defaultMix.enabled),
  style: z.enum(grooves).catch(defaultMix.style),
  backingVolume: z.number().finite().min(0).max(100).catch(defaultMix.backingVolume),
  guitarVolume: z.number().finite().min(0).max(100).catch(defaultMix.guitarVolume),
})

const metronomeSchema = z.object({
  sound: z.enum(clickSounds).catch(defaultMetronome.sound),
  clickVolume: z.number().finite().min(0).max(100).catch(defaultMetronome.clickVolume),
  clickMuted: z.boolean().catch(defaultMetronome.clickMuted),
  bpm: z.number().finite().min(30).max(240).catch(defaultMetronome.bpm),
  meter: z.enum(signatures).catch(defaultMetronome.meter),
  division: z.number().int().min(1).max(4).catch(defaultMetronome.division),
  accent: z.boolean().catch(defaultMetronome.accent),
  ramp: z.boolean().catch(defaultMetronome.ramp),
  every: z.number().int().min(1).catch(defaultMetronome.every),
  increment: z.number().int().min(1).catch(defaultMetronome.increment),
  limit: z.number().int().min(30).max(240).catch(defaultMetronome.limit),
  gaps: z.boolean().catch(defaultMetronome.gaps),
  audible: z.number().int().min(1).catch(defaultMetronome.audible),
  silent: z.number().int().min(1).catch(defaultMetronome.silent),
})

const singingSchema = z.object({
  mode: z.enum(modes).catch(initialSinging.mode),
  range: z.enum(ranges).catch(initialSinging.range),
  direction: z.enum(directions).catch(initialSinging.direction),
  prompt: z.enum(prompts).catch(initialSinging.prompt),
  // 兼容早期版本曾存下的「两个音」与现有「记 2 个」写法。
  length: z.string().catch(initialSinging.length) as z.ZodType<typeof initialSinging.length>,
  loop: z.boolean().catch(initialSinging.loop),
  beginnerNames: z.boolean().catch(initialSinging.beginnerNames),
  advancedNames: z.boolean().catch(initialSinging.advancedNames),
  answered: z.number().int().min(0).catch(initialSinging.answered),
  correct: z.number().int().min(0).catch(initialSinging.correct),
  best: z.number().int().min(0).catch(initialSinging.best),
})

const studySchema = z.object({
  song: z.number().int().min(0).catch(initialStudy.song),
  layer: z.number().int().min(0).catch(initialStudy.layer),
  done: z.array(z.string()).catch(initialStudy.done),
  practiceWithoutCapo: z.array(z.string()).catch(initialStudy.practiceWithoutCapo),
  drill: z.number().int().min(0).catch(initialStudy.drill),
  recentSongs: z.array(z.string()).catch([]),
  savedSongs: z.array(z.string()).catch([]),
  songLayers: z.record(z.string(), z.number().int().min(0).max(2)).catch({}),
  favorites: z.array(shapeNameSchema).catch(initialStudy.favorites),
  chord: shapeNameSchema.optional(),
  second: shapeNameSchema.optional(),
  beats: z.number().int().min(1).catch(initialStudy.beats),
  strumPattern: z.enum(strumPatternKeys).catch(initialStudy.strumPattern),
  strumClick: z.boolean().catch(initialStudy.strumClick),
  chordMode: z.enum(chordModes).optional(),
  // 兼容旧版专项训练字段，迁移后不再写回。
  bookChord: shapeNameSchema.optional(),
  first: shapeNameSchema.optional(),
  pattern: z.boolean().optional(),
  part: z.number().optional(),
})

const savedEnvelopeSchema = z.object({
  index: z
    .number()
    .int()
    .min(0)
    .max(lessons.length - 1),
  done: z.array(z.string()),
  mode: displaySchema.catch(initial.mode),
  times: z.record(z.string(), z.number().finite().min(0)).catch(initial.times),
  prefs: prefsSchema.catch(defaults),
  mix: mixSchema.catch(defaultMix),
  metronome: metronomeSchema.catch(defaultMetronome),
  tempos: z.record(z.string(), z.number().finite().min(30).max(240)).catch(initial.tempos),
  clips: z.array(clipSchema).min(1).catch(initial.clips),
  clipIndex: z.number().int().min(0).catch(initial.clipIndex),
  singing: singingSchema.catch(initialSinging),
  study: studySchema.optional(),
})

export function parseSaved(raw: unknown): Saved {
  const parsed = savedEnvelopeSchema.safeParse(raw)
  if (!parsed.success) return initial
  const data = parsed.data
  const { bookChord, first, part, pattern, ...studyRest } = data.study ?? {
    song: initialStudy.song,
    layer: initialStudy.layer,
    done: initialStudy.done,
    practiceWithoutCapo: initialStudy.practiceWithoutCapo,
    drill: initialStudy.drill,
    favorites: initialStudy.favorites,
    chord: undefined,
    second: undefined,
    beats: initialStudy.beats,
    strumPattern: initialStudy.strumPattern,
    strumClick: initialStudy.strumClick,
    chordMode: undefined,
    bookChord: undefined,
    first: undefined,
    pattern: undefined,
    part: undefined,
  }
  // 兼容旧的专项训练记录。转换模式恢复原来的两只手形，单和弦练习沿用最后的选择。
  const previous = part === 2 ? first : part === 1 ? studyRest.chord : bookChord
  const selected = previous ?? studyRest.chord ?? initialStudy.chord
  const chord = isShapeName(selected) ? selected : initialStudy.chord
  const chordMode = studyRest.chordMode ?? (part === 2 ? '和弦转换' : pattern ? '分解和弦' : '逐弦检查')
  const candidateSecond = studyRest.second ?? initialStudy.second
  const second =
    isShapeName(candidateSecond) && (chordMode !== '和弦转换' || candidateSecond !== chord)
      ? candidateSecond
      : chord === 'Am'
        ? 'C'
        : 'Am'
  const clipIndex = data.clipIndex < data.clips.length ? data.clipIndex : 0
  return {
    ...initial,
    index: data.index,
    done: data.done,
    mode: data.mode,
    times: data.times,
    prefs: data.prefs,
    mix: data.mix,
    metronome: data.metronome,
    tempos: data.tempos,
    clips: data.clips,
    clipIndex,
    singing: data.singing,
    study: {
      ...initialStudy,
      ...studyRest,
      drill: studyRest.drill < 8 ? studyRest.drill : 0,
      layer: studyRest.layer < 3 ? studyRest.layer : 0,
      chord,
      chordMode,
      second,
    },
  }
}

export function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initial
    return parseSaved(JSON.parse(raw))
  } catch {
    /* 浏览器禁用本地存储或内容损坏时，仍允许本次练习。 */
    return initial
  }
}

export function persistSaved(saved: Saved): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}
