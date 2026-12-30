import { tooltipVariants } from '@heroui/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/cn'

export type TooltipTarget = {
  el: HTMLElement
  title: string
  meta?: string
}

// 共享的单个浮层提示（基于 HeroUI Tooltip 样式），避免为每个音符包裹 trigger 节点而破坏谱面 flex/连梁布局。
export function AppTooltip({ target, onDismiss }: { target: TooltipTarget | null; onDismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; arrowX: number; below: boolean } | null>(null)

  useLayoutEffect(() => {
    if (!target || !ref.current || !target.el.isConnected) {
      setPos(null)
      return
    }
    const el = target.el
    // 原谱长音按钮较宽，优先锚定在音符数字、休止符或符干位置，而不是空白处中点。
    const mark = el.querySelector('.tab-number, .tab-rest, .tab-stroke-cell, .rhythm-stem')
    const anchorRect = (mark ?? el).getBoundingClientRect()
    const btnRect = el.getBoundingClientRect()
    const tipRect = ref.current.getBoundingClientRect()
    const anchorX = anchorRect.left + anchorRect.width / 2
    const gap = 8
    const below = btnRect.top - tipRect.height - gap < 8
    const top = below ? btnRect.bottom + gap : btnRect.top - tipRect.height - gap
    const idealLeft = anchorX - tipRect.width / 2
    const maxLeft = Math.max(8, window.innerWidth - tipRect.width - 8)
    const left = Math.min(Math.max(8, idealLeft), maxLeft)
    const arrowX = Math.min(Math.max(12, anchorX - left), tipRect.width - 12)
    setPos({ left, top, arrowX, below })
  }, [target])

  useEffect(() => {
    if (!target) return
    const close = () => onDismiss()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss()
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [target, onDismiss])

  if (!target) return null
  const base = tooltipVariants().base()
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className={cn(
        base,
        'pointer-events-none fixed z-[60] max-w-[260px] rounded-[10px] border border-[#2d4a3d]/15 bg-[#1f352c] px-2.5 py-1.5 text-[12px] leading-[1.45] text-[#f5f8f5] shadow-[0_8px_22px_#0c21182e]',
      )}
      style={pos ? { left: pos.left, top: pos.top, opacity: 1 } : { left: -9999, top: -9999, opacity: 0 }}
    >
      <div className="font-semibold tracking-[0.01em]">{target.title}</div>
      {target.meta && <div className="text-[11px] text-[#c7d9cf]">{target.meta}</div>}
      {pos && (
        <span
          aria-hidden
          className="absolute h-2 w-2 rotate-45 bg-[#1f352c]"
          style={{
            left: pos.arrowX - 4,
            ...(pos.below ? { top: -4 } : { bottom: -4 }),
          }}
        />
      )}
    </div>,
    document.body,
  )
}
