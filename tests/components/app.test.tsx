import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Router } from 'wouter'
import { memoryLocation } from 'wouter/memory-location'
import { App } from '../../src/app/App'
import { ErrorBoundary } from '../../src/components/ErrorBoundary'
import { parseSaved } from '../../src/app/storage'
import { Settings } from '../../src/features/guide/Guide'
import { defaults } from '../../src/hooks/player'
import { cn } from '../../src/lib/cn'

describe('工具函数与本地存储校验', () => {
  it('cn 正确合并条件类名并处理 Tailwind 冲突', () => {
    const active = true
    const hidden = false
    expect(cn('px-2 py-1', active && 'px-4', hidden && 'hidden')).toBe('py-1 px-4')
  })

  it('旧的节拍设置补齐音色与音量，四细分和总静音保持原值', () => {
    const old = {
      index: 0,
      done: [],
      prefs: { volume: 0 },
      metronome: { bpm: 96, division: 4, accent: false },
    }
    const migrated = parseSaved(old)
    expect(migrated.prefs.volume).toBe(0)
    expect(migrated.metronome).toMatchObject({
      ...old.metronome,
      sound: '电子',
      clickVolume: 80,
      clickMuted: false,
    })
    expect(
      parseSaved({ ...old, metronome: { ...old.metronome, sound: '未知', clickVolume: 256 } }).metronome,
    ).toEqual(migrated.metronome)
  })

  it('parseSaved 安全拒绝损坏数据并迁移旧版和弦字段', () => {
    const fallback = parseSaved({ index: 999, done: 'bad' })
    expect(fallback.index).toBe(0)
    expect(fallback.done).toEqual([])

    const migrated = parseSaved({
      index: 0,
      done: ['first'],
      prefs: { volume: 'oops' },
      study: { part: 2, first: 'Am', second: 'C' },
    })
    expect(migrated.done).toEqual(['first'])
    expect(migrated.prefs.volume).toBe(defaults.volume)
    expect(migrated.study.chordMode).toBe('和弦转换')
    expect(migrated.study.chord).toBe('Am')
    expect(migrated.study.second).toBe('C')
  })
})

describe('组件与路由交互', () => {
  it('Settings 开关能正确切换真钢弦吉他采样选项', () => {
    const setPrefs = vi.fn()
    render(<Settings prefs={{ ...defaults, realGuitar: false }} setPrefs={setPrefs} />)
    const toggle = screen.getByRole('switch', { name: /真钢弦吉他采样/ })
    expect(toggle).not.toBeChecked()
    fireEvent.click(toggle)
    expect(setPrefs).toHaveBeenCalledWith(expect.objectContaining({ realGuitar: true }))
  })

  it('App 通过路由切换到和弦库并更新当前导航标记', () => {
    const { hook } = memoryLocation({ path: '/' })
    render(
      <Router hook={hook}>
        <App />
      </Router>,
    )
    const chordsButton = screen.getByRole('button', { name: '和弦库' })
    fireEvent.click(chordsButton)
    expect(chordsButton).toHaveAttribute('aria-current', 'page')
    expect(screen.getByPlaceholderText(/搜索和弦/)).not.toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '全部和弦' }))
    expect(screen.getByPlaceholderText(/搜索和弦/)).toBeVisible()
  })

  it('ErrorBoundary 捕获渲染异常并展示可恢复提示页', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Crash = () => {
      throw new Error('模拟谱面异常')
    }
    try {
      render(
        <ErrorBoundary>
          <Crash />
        </ErrorBoundary>,
      )
      expect(screen.getByRole('alert')).toBeVisible()
      expect(screen.getByText('页面出了点小问题')).toBeVisible()
      expect(screen.getByText('模拟谱面异常')).toBeInTheDocument()
    } finally {
      spy.mockRestore()
    }
  })
})
