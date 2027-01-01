import { useMemo, useRef, useState } from 'react'
import { Popover } from '@heroui/react'
import { ChevronDown, Repeat } from 'lucide-react'
import { AppSelect } from './ui/AppSelect'

export type BarSection = {
  label: string
  bar: number
}

type Props = {
  startBar: number
  endBar: number
  totalBars: number
  pageBars: number
  currentPage: number
  customActive: boolean
  sections: BarSection[]
  onSelectPage: (pageIndex: number) => void
  onJump?: (bar: number) => void
  onSelectRange: (first: number, last: number, loopRange?: boolean) => void
}

// 曲库小节选择器：支持按段落直达、按当前分页快跳，或自定义起止小节范围直接查看/循环。
export function BarPicker({
  startBar,
  endBar,
  totalBars,
  pageBars,
  currentPage,
  customActive,
  sections,
  onSelectPage,
  onJump,
  onSelectRange,
}: Props) {
  const [open, setOpen] = useState(false)
  const [draftFrom, setDraftFrom] = useState(startBar)
  const [draftTo, setDraftTo] = useState(endBar)
  const [layout, setLayout] = useState<{ placement: 'top' | 'bottom'; maxHeight: number }>({
    placement: 'bottom',
    maxHeight: 460,
  })
  const anchorRef = useRef<HTMLSpanElement>(null)

  const pages = useMemo(() => {
    const list: { index: number; first: number; last: number; section?: string }[] = []
    for (let first = 1, index = 0; first <= totalBars; first += pageBars, index++) {
      const last = Math.min(first + pageBars - 1, totalBars)
      const section = sections.find((s) => s.bar >= first && s.bar <= last)?.label
      list.push({ index, first, last, section })
    }
    return list
  }, [totalBars, pageBars, sections])

  const barOptions = useMemo(
    () =>
      Array.from({ length: totalBars }, (_, i) => ({
        value: String(i + 1),
        label: `第 ${i + 1} 节`,
      })),
    [totalBars],
  )

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setDraftFrom(startBar)
      setDraftTo(endBar)
      const rect = anchorRef.current?.getBoundingClientRect()
      if (rect) {
        const dock = document.querySelector('.play-dock')?.getBoundingClientRect().height ?? 78
        const spaceBelow = window.innerHeight - dock - rect.bottom - 8
        const spaceAbove = rect.top - 68
        const placement = spaceBelow >= 300 || spaceBelow >= spaceAbove ? 'bottom' : 'top'
        const isDesktop = window.innerWidth >= 768
        const bonus = isDesktop ? 20 : 0
        const available = placement === 'bottom' ? spaceBelow : spaceAbove
        setLayout({
          placement,
          maxHeight: Math.min(isDesktop ? 500 : 460, Math.max(220, Math.floor(available + bonus))),
        })
      }
    }
    setOpen(next)
  }

  return (
    <span ref={anchorRef} className="inline-flex">
      <Popover isOpen={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger className="phrase-trigger" aria-label="选择要显示的小节">
          <b>
            第 {startBar === endBar ? startBar : `${startBar}–${endBar}`} 小节 <small>/ {totalBars}</small>
          </b>
          <ChevronDown aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Content
          placement={layout.placement}
          offset={4}
          shouldFlip={false}
          containerPadding={12}
          className="bar-picker-popover"
        >
          <Popover.Dialog
            className="bar-picker-panel"
            aria-label="选择小节"
            style={{ maxHeight: layout.maxHeight }}
          >
            <div className="bar-picker-head">
              <strong>选择小节</strong>
              <span>共 {totalBars} 小节</span>
            </div>

            <div className="bar-picker-scroll">
              {sections.length > 0 && (
                <div className="bar-picker-block">
                  <span className="bar-picker-label">段落直达</span>
                  <div className="bar-picker-chips">
                    {sections.map((s) => {
                      const targetPage = Math.floor((s.bar - 1) / pageBars)
                      const active = s.bar >= startBar && s.bar <= endBar
                      return (
                        <button
                          key={`${s.label}-${s.bar}`}
                          type="button"
                          className={'bar-picker-chip' + (active ? ' active' : '')}
                          onClick={() => {
                            if (onJump) onJump(s.bar)
                            else onSelectPage(targetPage)
                            setOpen(false)
                          }}
                        >
                          <span>{s.label}</span>
                          <small>{s.bar}</small>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="bar-picker-block">
                <span className="bar-picker-label">按每 {pageBars} 小节跳转</span>
                <div className="bar-picker-grid">
                  {pages.map((p) => {
                    const active = !customActive && p.index === currentPage
                    return (
                      <button
                        key={p.index}
                        type="button"
                        className={'bar-picker-page' + (active ? ' active' : '')}
                        title={
                          p.section ? `${p.first}–${p.last} 小节 · ${p.section}` : `${p.first}–${p.last} 小节`
                        }
                        onClick={() => {
                          onSelectPage(p.index)
                          setOpen(false)
                        }}
                      >
                        {p.first === p.last ? p.first : `${p.first}–${p.last}`}
                        {p.section && <i aria-hidden="true" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="bar-picker-block bar-picker-range">
              <span className="bar-picker-label">自定义小节区间</span>
              <div className="bar-picker-selects">
                <label>
                  <span>从</span>
                  <AppSelect
                    compact
                    label="起始小节"
                    value={String(draftFrom)}
                    options={barOptions}
                    triggerClassName="min-w-[82px]"
                    popoverClassName="max-h-[240px] overflow-y-auto"
                    onChange={(v) => {
                      const n = Number(v)
                      setDraftFrom(n)
                      if (n > draftTo) setDraftTo(n)
                    }}
                  />
                </label>
                <label>
                  <span>到</span>
                  <AppSelect
                    compact
                    label="结束小节"
                    value={String(draftTo)}
                    options={barOptions}
                    triggerClassName="min-w-[82px]"
                    popoverClassName="max-h-[240px] overflow-y-auto"
                    onChange={(v) => {
                      const n = Number(v)
                      setDraftTo(n)
                      if (n < draftFrom) setDraftFrom(n)
                    }}
                  />
                </label>
              </div>
              <div className="bar-picker-actions">
                <button
                  type="button"
                  className="bar-picker-show"
                  onClick={() => {
                    onSelectRange(draftFrom, draftTo, false)
                    setOpen(false)
                  }}
                >
                  只看这 {draftTo - draftFrom + 1} 节
                </button>
                <button
                  type="button"
                  className="bar-picker-loop"
                  onClick={() => {
                    onSelectRange(draftFrom, draftTo, true)
                    setOpen(false)
                  }}
                >
                  <Repeat aria-hidden="true" />
                  循环这 {draftTo - draftFrom + 1} 节
                </button>
              </div>
            </div>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </span>
  )
}
