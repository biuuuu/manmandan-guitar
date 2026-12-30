import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { Step } from '../../lib/music'

export type ChordPreviewState = {
  el: HTMLElement
  name: string
  shape: string
  barre?: Step['chordBarre']
  pinned: boolean
}

function ChordDiagramSvg({
  shape,
  barre,
  detailed = false,
}: {
  shape: string
  barre?: Step['chordBarre']
  detailed?: boolean
}) {
  const frets = [...shape].map((p) => (p === 'x' ? -1 : Number(p)))
  const positive = frets.filter((fret) => fret > 0)
  const lowest = positive.length ? Math.min(...positive) : 1
  const first = positive.length && Math.max(...frets) > 5 ? lowest : 1
  const width = 31
  const top = 11
  const row = 7
  return (
    <svg viewBox={detailed ? '0 0 47 56' : '0 0 47 49'} aria-hidden="true">
      {first > 1 && (
        <text x={detailed ? '1.5' : '1'} y={top + 5}>
          {first}
        </text>
      )}
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          d={`M10 ${top + i * row}h${width}`}
          className={i === 0 && first === 1 ? 'nut' : undefined}
        />
      ))}
      {frets.map((fret, i) => {
        const x = 10 + (i * width) / 5
        return (
          <g key={i}>
            <path d={`M${x} ${top}v${5 * row}`} />
            {fret === -1 && (
              <text x={x} y="8" textAnchor="middle">
                ×
              </text>
            )}
            {fret === 0 && <circle cx={x} cy="5.5" r="2" fill="none" />}
            {fret > 0 && (
              <circle
                cx={x}
                cy={top + (fret - first + 0.5) * row}
                r={detailed ? '2.65' : '2.4'}
                className={detailed ? 'finger-dot' : undefined}
              />
            )}
            {detailed && (
              <text x={x} y="53" textAnchor="middle" className="string-num">
                {6 - i}
              </text>
            )}
          </g>
        )
      })}
      {barre && (
        <path
          data-fret={barre.fret}
          className="barre"
          d={`M${10 + ((6 - barre.from) * width) / 5} ${top + (barre.fret - first + 0.5) * row}H${10 + ((6 - barre.to) * width) / 5}`}
        />
      )}
    </svg>
  )
}

function chordFingeringInfo(
  shape: string,
  barre?: Step['chordBarre'],
): { barreText: string | null; notes: string[] } {
  const frets = [...shape].map((p) => (p === 'x' ? -1 : Number(p)))
  const barreText = barre ? `横按 ${barre.fret} 品（${barre.from}–${barre.to} 弦）` : null
  const notes: string[] = []
  frets.forEach((fret, i) => {
    const str = 6 - i
    if (fret > 0 && !(barre && fret === barre.fret && str <= barre.from && str >= barre.to)) {
      notes.push(`${str}弦${fret}品`)
    }
  })
  return { barreText, notes }
}

export function ChordPreviewCard({
  preview,
  onClose,
}: {
  preview: ChordPreviewState | null
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!preview || !ref.current || !preview.el.isConnected) {
      setPos(null)
      return
    }
    const anchor = preview.el.getBoundingClientRect()
    const card = ref.current.getBoundingClientRect()
    const gap = 10
    const below = anchor.top - card.height - gap < 8
    const idealTop = below ? anchor.bottom + gap : anchor.top - card.height - gap
    const maxTop = Math.max(8, window.innerHeight - card.height - 8)
    const top = Math.min(Math.max(8, idealTop), maxTop)
    const idealLeft = anchor.left + anchor.width / 2 - card.width / 2
    const maxLeft = Math.max(8, window.innerWidth - card.width - 8)
    const left = Math.min(Math.max(8, idealLeft), maxLeft)
    setPos({ left, top })
  }, [preview])

  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onScroll = () => onClose()
    const onDown = (e: PointerEvent) => {
      if (!preview.pinned) return
      const target = e.target as Node
      if (ref.current?.contains(target) || preview.el.contains(target)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [preview, onClose])

  if (!preview) return null
  const { barreText, notes } = chordFingeringInfo(preview.shape, preview.barre)
  return createPortal(
    <div
      ref={ref}
      data-chord-preview={preview.pinned ? 'pinned' : 'hover'}
      className={'chord-preview-card' + (preview.pinned ? ' pinned' : '')}
      style={pos ? { left: pos.left, top: pos.top, opacity: 1 } : { left: -9999, top: -9999, opacity: 0 }}
    >
      <div className="chord-preview-head">
        <b>{preview.name}</b>
        {preview.pinned ? (
          <button type="button" aria-label="关闭和弦放大图" onClick={onClose}>
            <X size={14} />
          </button>
        ) : (
          <span>点击固定</span>
        )}
      </div>
      <div className="chord-preview-diagram">
        <ChordDiagramSvg shape={preview.shape} barre={preview.barre} detailed />
      </div>
      <small className="chord-fingering">
        {barreText && <span className="chord-fingering-barre">{barreText}</span>}
        {notes.length > 0 ? (
          <span className="chord-fingering-notes">
            {notes.map((item) => (
              <span key={item} className="chord-fingering-item">
                {item}
              </span>
            ))}
          </span>
        ) : (
          !barreText && <span>空弦即可弹响</span>
        )}
      </small>
    </div>,
    document.body,
  )
}

export function TabChord({
  name,
  shape,
  barre,
  active = false,
  onHover,
  onLeave,
  onPin,
}: {
  name: string
  shape?: string
  barre?: Step['chordBarre']
  active?: boolean
  onHover?: (el: HTMLElement, name: string, shape: string, barre?: Step['chordBarre']) => void
  onLeave?: () => void
  onPin?: (el: HTMLElement, name: string, shape: string, barre?: Step['chordBarre']) => void
}) {
  if (!shape) return <b className="chord-name">{name}</b>
  return (
    <span
      className={'chord-name tab-chord' + (active ? ' active' : '')}
      data-shape={shape}
      onPointerEnter={(e) => {
        if (e.pointerType === 'touch') return
        e.stopPropagation()
        onHover?.(e.currentTarget, name, shape, barre)
      }}
      onPointerLeave={(e) => {
        e.stopPropagation()
        onLeave?.()
      }}
      onClick={(e) => {
        e.stopPropagation()
        onPin?.(e.currentTarget, name, shape, barre)
      }}
    >
      <b>{name}</b>
      <ChordDiagramSvg shape={shape} barre={barre} />
    </span>
  )
}
