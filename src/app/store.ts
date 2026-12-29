import { create } from 'zustand'
import { day, load, persistSaved, type Saved } from './storage'

type PracticeStore = {
  saved: Saved
  storageBlocked: boolean
  patch: (part: Partial<Saved>) => void
  update: (fn: (prev: Saved) => Saved) => void
  tickClock: () => void
}

export const usePracticeStore = create<PracticeStore>((set) => ({
  saved: load(),
  storageBlocked: false,
  patch: (part) => set((state) => ({ saved: { ...state.saved, ...part } })),
  update: (fn) => set((state) => ({ saved: fn(state.saved) })),
  tickClock: () =>
    set((state) => {
      const d = day()
      const times = state.saved.times
      return { saved: { ...state.saved, times: { ...times, [d]: (times[d] ?? 0) + 1 } } }
    }),
}))

// 保持原有的 localStorage 键名与 JSON 结构，避免影响既有用户进度和迁移测试。
usePracticeStore.subscribe((state, prev) => {
  if (state.saved === prev.saved) return
  if (!persistSaved(state.saved) && !state.storageBlocked) {
    usePracticeStore.setState({ storageBlocked: true })
  }
})

// 与原 useEffect 行为一致：启动时即写入一次并检测存储是否被禁用。
if (!persistSaved(usePracticeStore.getState().saved)) {
  usePracticeStore.setState({ storageBlocked: true })
}
