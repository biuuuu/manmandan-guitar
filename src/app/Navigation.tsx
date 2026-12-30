import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AudioLines, Settings, ChevronDown } from 'lucide-react'
import { Brand } from '../components/Art'

import type { Page } from './routes'

const practice = [
  ['practice', '练习室'],
  ['training', '基本功练习'],
  ['solfege', '唱名练习'],
  ['explore', '指板探索'],
] as const
const tools = [
  ['metronome', '节拍器'],
  ['guide', '乐理手册'],
] as const

export function Navigation({
  page,
  go,
  clock,
  tune,
  settings,
}: {
  page: Page
  go: (p: Page) => void
  clock: ReactNode
  tune: () => void
  settings: () => void
}) {
  const [menu, setMenu] = useState<'练习' | '工具' | null>(null)
  const ref = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!menu) return
    function close(ev: Event) {
      if (!ref.current?.contains(ev.target as Node)) setMenu(null)
    }
    function escape(ev: KeyboardEvent) {
      if (ev.key === 'Escape') {
        setMenu(null)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  function visit(p: Page) {
    setMenu(null)
    go(p)
  }
  function group(label: '练习' | '工具', items: readonly (readonly [Page, string])[]) {
    const selected = items.some(([key]) => page === key)
    return (
      <div className="section-picker">
        <button
          aria-current={selected ? 'page' : undefined}
          aria-expanded={menu === label}
          onClick={(e) => {
            trigger.current = e.currentTarget
            setMenu(menu === label ? null : label)
          }}
        >
          {label}
          <ChevronDown />
        </button>
        {menu === label && (
          <div className="section-list">
            {items.map(([key, title]) => (
              <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => visit(key)}>
                {title}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <header className="site-head">
      <div className="site-row">
        <button aria-label="慢慢弹" className="wordmark" onClick={() => visit('practice')}>
          <Brand />
          <span>慢慢弹</span>
        </button>
        <nav aria-label="主导航" className="sections" ref={ref}>
          {group('练习', practice)}
          <button
            aria-label="练习曲库"
            aria-current={['library', 'song', 'clips'].includes(page) ? 'page' : undefined}
            onClick={() => visit('library')}
          >
            曲库
          </button>
          <button
            aria-label="和弦库"
            aria-current={page === 'chords' ? 'page' : undefined}
            onClick={() => visit('chords')}
          >
            和弦
          </button>
          {group('工具', tools)}
        </nav>
        <div className="head-actions">
          {clock}
          <button
            aria-label="快速调音"
            title="快速调音"
            aria-haspopup="dialog"
            className="quick-tune"
            onClick={tune}
          >
            <AudioLines />
            <span>调音</span>
          </button>
          <button aria-label="练习设置" title="练习设置" aria-haspopup="dialog" onClick={settings}>
            <Settings />
          </button>
        </div>
      </div>
    </header>
  )
}
