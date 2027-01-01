import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { pageFromLocation, pathByPage, phoneLabels, phoneParent, type Page } from '../app/routes'
import { useEffect, useState, useSyncExternalStore } from 'react'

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

// 只在本次使用期间记住手机栏目的搜索和筛选，切走后可以卸载页面、停止试听。
export function createTabView<T extends object>(initial: T) {
  let saved = initial
  return function useTabView() {
    const phone = usePhone()
    const [value, setValue] = useState(() => (phone ? saved : initial))
    useEffect(() => {
      if (phone) saved = value
    }, [phone, value])
    return [value, setValue] as const
  }
}

export function usePhoneBack() {
  const [url, navigate] = useLocation()
  const entry = useHistoryState<{ phoneFrom?: keyof typeof phoneLabels } | null>()
  const fallback = phoneParent[pageFromLocation(url)]
  if (!fallback) return null
  // 来源随浏览器历史项保存，刷新或前进后仍能区分从「练习」和「工具」打开的指板。
  const from = entry?.phoneFrom
  return {
    label: phoneLabels[from ?? fallback],
    back: () => {
      if (from) window.history.back()
      else navigate(pathByPage[fallback], { replace: true })
    },
  }
}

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
export function useLastRoom(page: Page, phone: boolean) {
  useEffect(() => {
    if (phone && page === 'chords') return
    if (!['song', 'practice', 'training', 'solfege', 'chords', 'chordPractice', 'clips'].includes(page))
      return
    try {
      localStorage.setItem(lastKey, page === 'chordPractice' ? 'chords' : page)
    } catch {
      /* 禁用存储时仍可进入课程。 */
    }
  }, [page, phone])
}
