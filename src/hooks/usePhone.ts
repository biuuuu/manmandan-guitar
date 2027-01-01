import type { Page } from '../app/routes'
import { useEffect, useSyncExternalStore } from 'react'

// 横过来的手机会超过普通窄屏断点，由触控能力和短边共同判断，避免重新挂载播放器。
function media(query: string) {
  const list = typeof window !== 'undefined' && window.matchMedia?.(query)
  const subscribe = (update: () => void) => {
    if (!list) return () => {}
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }
  const matches = () => !!list && list.matches
  return () => useSyncExternalStore(subscribe, matches, () => false)
}
export const usePhone = media(
  '(max-width: 675px), (pointer: coarse) and (orientation: landscape) and (max-height: 540px)',
)
export const useLandscape = media('(orientation: landscape) and (max-height: 540px)')

export function useKeepAwake(active: boolean) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let lock: WakeLockSentinel | undefined
    let disposed = false
    async function request() {
      if (document.hidden || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        // 异步授权期间可能已经退出跟练，不能遗留常亮锁。
        if (disposed || document.hidden) await next.release()
        else lock = next
      } catch {
        /* 低电量、非安全上下文或权限不足时正常练习。 */
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}

export const lastKey = 'manmandan:last-room'
export function useLastRoom(page: Page) {
  useEffect(() => {
    if (!['song', 'practice', 'training', 'solfege', 'chords', 'clips'].includes(page)) return
    try {
      localStorage.setItem(lastKey, page)
    } catch {
      /* 禁用存储时仍可进入课程。 */
    }
  }, [page])
}
