import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PwaUpdate } from '../../src/app/PwaUpdate'

const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker')
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'serviceWorker', original)
  else Reflect.deleteProperty(navigator, 'serviceWorker')
})

function mockWorker(controlled: boolean) {
  const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() })
  const registration = Object.assign(new EventTarget(), {
    installing: null as typeof worker | null,
    waiting: null as typeof worker | null,
    update: vi.fn().mockResolvedValue(undefined),
  })
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn().mockResolvedValue(registration),
  })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
  return { serviceWorker, registration, worker }
}

it('有新版本时等待用户确认，控制权切换后才刷新', async () => {
  const { serviceWorker, registration, worker } = mockWorker(true)
  const reload = vi.fn()
  render(<PwaUpdate enabled reload={reload} />)
  await waitFor(() => expect(registration.update).toHaveBeenCalled())
  expect(serviceWorker.register).toHaveBeenCalledWith(expect.stringMatching(/\/sw\.js$/), {
    updateViaCache: 'none',
  })
  registration.installing = worker
  act(() => registration.dispatchEvent(new Event('updatefound')))
  registration.waiting = worker
  worker.state = 'installed'
  act(() => worker.dispatchEvent(new Event('statechange')))
  expect(screen.getByText(/新版本已准备好/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '立即更新' }))
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  expect(reload).not.toHaveBeenCalled()
  act(() => serviceWorker.dispatchEvent(new Event('controllerchange')))
  expect(reload).toHaveBeenCalledOnce()
})

it('首次安装不显示更新提示，单文件模式不注册 PWA', async () => {
  const { serviceWorker } = mockWorker(false)
  const view = render(<PwaUpdate enabled />)
  await waitFor(() => expect(serviceWorker.register).toHaveBeenCalledOnce())
  act(() => serviceWorker.dispatchEvent(new Event('controllerchange')))
  expect(screen.queryByText(/新版本已准备好/)).not.toBeInTheDocument()
  view.unmount()
  serviceWorker.register.mockClear()
  render(<PwaUpdate enabled={false} />)
  expect(serviceWorker.register).not.toHaveBeenCalled()
})

it('已经等待的新版本会提示，恢复联网时主动检查', async () => {
  const { serviceWorker, registration, worker } = mockWorker(true)
  registration.waiting = worker
  render(<PwaUpdate enabled />)
  expect(await screen.findByText(/新版本已准备好/)).toBeVisible()
  await waitFor(() => expect(registration.update).toHaveBeenCalled())
  registration.update.mockClear()
  act(() => window.dispatchEvent(new Event('online')))
  expect(registration.update).toHaveBeenCalledOnce()
  registration.update.mockClear()
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  expect(registration.update).toHaveBeenCalledOnce()
  expect(serviceWorker.register).toHaveBeenCalledOnce()
})
