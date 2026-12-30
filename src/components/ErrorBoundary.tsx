import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { error: Error | null }

// 全局渲染错误兜底，避免单个异常分支或损坏谱面导致整页白屏。
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('应用渲染异常：', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main
        role="alert"
        className="mx-auto flex min-h-screen max-w-[520px] flex-col items-center justify-center gap-4 px-6 text-center"
      >
        <h1 className="text-dark text-2xl font-bold">页面出了点小问题</h1>
        <p className="text-gray text-sm leading-relaxed">
          当前练习进度仍保存在本地浏览器中。你可以先尝试重新渲染，或刷新页面继续练习。
        </p>
        <details className="w-full rounded-lg border border-[#dbdcd2] bg-white px-4 py-2 text-left text-xs text-[#616b63]">
          <summary className="cursor-pointer font-medium">查看错误详情</summary>
          <pre className="mt-2 break-all whitespace-pre-wrap">{this.state.error.message}</pre>
        </details>
        <div className="flex gap-3">
          <button
            type="button"
            className="rounded-lg bg-[#e6ede5] px-4 py-2 text-sm font-medium text-[#175640]"
            onClick={() => this.setState({ error: null })}
          >
            重试
          </button>
          <button
            type="button"
            className="rounded-lg bg-[#175640] px-4 py-2 text-sm font-medium text-white"
            onClick={() => window.location.reload()}
          >
            刷新页面
          </button>
        </div>
      </main>
    )
  }
}
