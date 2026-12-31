import { useEffect, useRef, useState } from 'react'

type PwaUpdateProps = { enabled?: boolean; reload?: () => void }
const refreshPage = () => window.location.reload()

export function PwaUpdate({
  enabled = import.meta.env.MODE === 'pwa',
  reload = refreshPage,
}: PwaUpdateProps) {
  const [ready, setReady] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const activating = useRef(false)
  const reloadRef = useRef(reload)

  useEffect(() => {
    reloadRef.current = reload
  }, [reload])

  useEffect(() => {
    if (!enabled || !('serviceWorker' in navigator) || window.location.protocol === 'file:') return
    const workers = navigator.serviceWorker
    let active = true
    let controlled = !!workers.controller
    let registration: ServiceWorkerRegistration | undefined
    const watched = new Map<ServiceWorker, () => void>()

    // 首次安装不提示更新；其他页面触发更新后，本页也提示用户刷新。
    const onControllerChange = () => {
      if (controlled) {
        if (activating.current) reloadRef.current()
        else setReady(true)
      }
      controlled = true
    }
    const watch = (worker: ServiceWorker | null) => {
      if (!worker || watched.has(worker)) return
      const onStateChange = () => {
        if (active && worker.state === 'installed' && workers.controller) setReady(true)
      }
      watched.set(worker, onStateChange)
      worker.addEventListener('statechange', onStateChange)
      onStateChange()
    }
    const onUpdateFound = () => watch(registration?.installing ?? null)
    const check = () => {
      if (!active || document.hidden || navigator.onLine === false || !registration) return
      void registration.update().catch(() => {})
    }
    const onVisibility = () => {
      if (!document.hidden) check()
    }
    workers.addEventListener('controllerchange', onControllerChange)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', check)
    // 只在 PWA 模式注册一次，更新检查不复用浏览器缓存的 service worker 脚本。
    void workers
      .register(new URL('sw.js', document.baseURI).href, { updateViaCache: 'none' })
      .then((reg) => {
        if (!active) return
        registration = reg
        registrationRef.current = reg
        if (reg.waiting && workers.controller) setReady(true)
        reg.addEventListener('updatefound', onUpdateFound)
        watch(reg.installing)
        check()
      })
      .catch(() => {})
    const timer = window.setInterval(check, 60 * 60 * 1000)
    return () => {
      active = false
      registrationRef.current = null
      window.clearInterval(timer)
      registration?.removeEventListener('updatefound', onUpdateFound)
      for (const [worker, listener] of watched) worker.removeEventListener('statechange', listener)
      workers.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', check)
    }
  }, [enabled])

  const applyUpdate = () => {
    const waiting = registrationRef.current?.waiting
    if (!waiting) {
      reloadRef.current()
      return
    }
    // 工作线程确认接管后才刷新，确保页面取得新版本的入口和分包。
    activating.current = true
    waiting.postMessage({ type: 'SKIP_WAITING' })
  }

  if (!ready) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-3 z-[100] flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-orange/30 bg-panel px-4 py-3 text-sm shadow-lg"
    >
      <span>新版本已准备好，练习结束后可更新。</span>
      <button
        className="shrink-0 rounded-lg bg-orange px-3 py-2 font-semibold text-white"
        onClick={applyUpdate}
      >
        立即更新
      </button>
    </div>
  )
}
