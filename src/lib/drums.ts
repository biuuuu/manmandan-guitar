import type { Drum } from './groove.ts'

// Vite 将实录单击内联到应用中，开发服务、离线单页和 PWA 使用同一套声音。
const files = import.meta.glob<string>('../assets/drums/*.wav', {
  eager: true,
  query: '?inline',
  import: 'default',
})

export async function loadDrums(ctx: AudioContext) {
  const kit = new Map<Drum, AudioBuffer>()
  await Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      const name = path.split('/').pop()!.slice(0, -4) as Drum
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
      kit.set(name, await ctx.decodeAudioData(bytes.buffer))
    }),
  )
  return kit
}
