import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { audio } from '../lib/audio'
import { detect, type Reading } from '../lib/listening'

const empty = { hz: 0, level: 0 }
export function useInput(onRead?: (r: Reading) => void) {
  const [value, setValue] = useState<Reading>(empty)
  const [status, setStatus] = useState<'idle' | 'asking' | 'live'>('idle')
  const [error, setError] = useState('')
  const receive = useRef(onRead)
  useEffect(() => {
    receive.current = onRead
  })
  const channel = useRef({
    id: 0,
    timer: 0,
    source: null as MediaStreamAudioSourceNode | null,
    stream: null as MediaStream | null,
  })
  // 不让输入接入扬声器。停止时必须释放每个媒体轨道，断开分析器本身并不会令麦克风熄灯。
  function release() {
    const c = channel.current
    c.id++
    window.clearInterval(c.timer)
    c.source?.disconnect()
    c.stream?.getTracks().forEach((t) => t.stop())
    c.stream = null
    c.source = null
  }
  function stop() {
    release()
    setStatus('idle')
    setValue(empty)
    setError('')
  }
  async function start() {
    stop()
    audio.stop()
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('当前页面不能访问麦克风。请用 Chrome 打开，或双击工程里的「本机麦克风版.command」。')
      return
    }
    const c = channel.current,
      id = c.id
    setStatus('asking')
    try {
      await audio.enable()
      if (id !== c.id) return
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      })
      // 权限弹窗可能在切页或取消之后才返回，过期结果不能重新开启监听。
      if (id !== c.id || document.hidden) {
        stream.getTracks().forEach((t) => t.stop())
        if (id === c.id) stop()
        return
      }
      c.stream = stream
      const ctx = audio.ctx!
      const analyser = ctx.createAnalyser()
      analyser.fftSize = ctx.sampleRate > 64000 ? 8192 : 4096
      const data = new Float32Array(analyser.fftSize)
      c.source = ctx.createMediaStreamSource(stream)
      c.source.connect(analyser)
      stream.getAudioTracks()[0].onended = () => {
        if (id === c.id) {
          stop()
          setError('麦克风已断开，请检查设备后重试。')
        }
      }
      setStatus('live')
      c.timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(data)
        const reading = detect(data, ctx.sampleRate)
        setValue(reading)
        receive.current?.(reading)
      }, 50)
    } catch (e) {
      if (c.id !== id) return
      stop()
      const message = e instanceof DOMException ? e.name : ''
      setError(
        message === 'NotAllowedError'
          ? '麦克风权限未开启。请在浏览器和系统的麦克风设置里允许访问后重试。'
          : message === 'NotFoundError'
            ? '没有找到麦克风，请连接输入设备后重试。'
            : '无法读取麦克风，请检查声音输入设备，或用 Chrome 打开。',
      )
    }
  }
  const onStop = useEffectEvent(() => stop())
  const onRelease = useEffectEvent(() => release())
  useEffect(() => {
    const hide = () => {
      if (document.hidden) onStop()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', onStop)
    return () => {
      onRelease()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', onStop)
    }
  }, [])
  return { status, active: status !== 'idle', error, value, start, stop }
}
