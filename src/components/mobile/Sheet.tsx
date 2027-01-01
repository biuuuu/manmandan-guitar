import { Modal } from '@heroui/react'
import { useRef, type ReactNode } from 'react'

// 保留 HeroUI 的焦点管理、背景滚动锁和返回焦点。只有标题把手响应下拉，列表和滑杆独立滚动。
export function Sheet({
  title,
  close,
  children,
  className = '',
}: {
  title: string
  close: () => void
  children: ReactNode
  className?: string
}) {
  const start = useRef<number | null>(null)
  return (
    <Modal.Backdrop
      className="phone-backdrop"
      isOpen
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Modal.Container className="phone-container" placement="bottom" scroll="inside">
        <Modal.Dialog className={'phone-sheet ' + className}>
          <Modal.Header
            className="phone-sheet-head"
            onPointerDown={(e) => {
              if ((e.target as Element).closest('button')) return
              start.current = e.clientY
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (start.current !== null)
                e.currentTarget.parentElement!.style.translate =
                  '0 ' + Math.max(0, e.clientY - start.current) + 'px'
            }}
            onPointerUp={(e) => {
              if (start.current !== null && e.clientY - start.current > 56) close()
              start.current = null
              e.currentTarget.parentElement!.style.translate = ''
            }}
            onPointerCancel={(e) => {
              start.current = null
              e.currentTarget.parentElement!.style.translate = ''
            }}
          >
            <Modal.Heading>{title}</Modal.Heading>
            <Modal.CloseTrigger aria-label="关闭" />
          </Modal.Header>
          <Modal.Body className="phone-sheet-body">{children}</Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  )
}
