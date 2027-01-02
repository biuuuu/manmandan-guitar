import { Box } from 'lucide-react'
import { lazy, Suspense } from 'react'
import type { Player } from '../../hooks/player'

// 保持模型、几何计算与 Three.js 在独立的按需加载边界内。
const Viewer = lazy(() => import('./Guitar3D').then((m) => ({ default: m.Guitar3D })))
export function Open3D({ open }: { open: () => void }) {
  return (
    <button type="button" className="open-guitar3d" onClick={open} aria-label="3D 指法">
      <Box />
      3D 指法
    </button>
  )
}
export function Viewer3D({
  player,
  close,
  collapse,
}: {
  player: Player
  close: () => void
  collapse?: () => void
}) {
  return (
    <Suspense
      fallback={
        <div role="status" className="g3-wait">
          正在准备立体指板…
        </div>
      }
    >
      <Viewer player={player} close={close} collapse={collapse} />
    </Suspense>
  )
}
