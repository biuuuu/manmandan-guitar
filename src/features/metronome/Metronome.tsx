import { useMix } from '../../components/MixContext'
import { usePhone } from '../../hooks/usePhone'
import { Sheet } from '../../components/mobile/Sheet'
import { Button, Input, ToggleButton } from '@heroui/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Hand, Minus, Plus, Play, Square, Volume2, VolumeX, SlidersHorizontal, Guitar } from 'lucide-react'
import { Accompaniment, ClickChoices } from '../../components/Accompaniment'
import { AppSelect } from '../../components/ui/AppSelect'
import { AppSlider } from '../../components/ui/AppSlider'
import { cn } from '../../lib/cn'
import { MetronomeIcon } from '../../components/Art'
import { Switch } from '../guide/Guide'
import { audio } from '../../lib/audio'
import { ticksPerBeat } from '../../lib/groove'
import type { ClickSound } from '../../lib/click'
import {
  barPlan,
  defaultMetronome,
  maxBpm,
  meterGrid,
  minBpm,
  pulseType,
  safeBpm,
  signatures,
  tapTempo,
  type MetronomeSettings,
} from '../../lib/rhythm'
type Props = {
  options: MetronomeSettings
  update: (settings: MetronomeSettings) => void
  running: boolean
  setRunning: (on: boolean) => void
  volume: number
  setVolume: (n: number) => void
  report: (message: string) => void
  blocked: boolean
}

function useBeatClock(options: MetronomeSettings, running: boolean) {
  const getSettings = useEffectEvent(() => options)
  const [pulse, setPulse] = useState(0)
  const arm = useRef<SVGGElement>(null)
  const { beats, parts } = meterGrid(options)
  useEffect(() => {
    if (!running) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pending: { when: number; step: number }[] = []
    let frame = 0
    // 摆锤与点击声按用户选择的细分走。伴奏共享同一时钟，独立读取每拍 12 格。
    const stride = ticksPerBeat / parts
    let tick = 0
    let next = audio.now + 0.06
    let previous = -1
    let period = 60 / getSettings().bpm / ticksPerBeat
    let last = { when: next, step: 0 }
    // 音频提前排队，画面按同一个 AudioContext 时钟追踪。速度调整不重置小节。
    function schedule() {
      const latest = getSettings()
      const now = audio.now
      // 跨小节的最后一段间隔仍采用上一小节速度，新速度从下一小节第一拍起生效。
      const desired = 60 / barPlan(Math.max(0, Math.floor((tick - 1) / stride)), latest).bpm / ticksPerBeat
      if (desired !== period) {
        if (previous >= 0) next = Math.max(now + 0.012, previous + desired)
        period = desired
      }
      if (next < now - 0.05) next = now + 0.018
      while (next <= now + 0.09) {
        const step = Math.floor(tick / stride)
        const plan = barPlan(step, latest)
        period = 60 / plan.bpm / ticksPerBeat
        if (tick % stride === 0) {
          const type = pulseType(step, latest)
          if (!plan.quiet) audio.click(type === 'accent', next, type === 'sub', latest.sound)
          pending.push({ when: next, step })
        }
        if (!plan.quiet)
          audio.drumTick(
            Math.floor(tick / ticksPerBeat) % beats,
            tick % ticksPerBeat,
            beats,
            latest.meter === '6/8',
            next,
          )
        previous = next
        next += period
        tick++
      }
    }
    function draw() {
      const now = audio.now
      while (pending.length && pending[0].when <= now) {
        last = pending.shift()!
        setPulse(last.step)
      }
      // 摆锤在每个正拍到达左右端点，细分音只更新小圆点。
      if (arm.current) {
        const end = pending[0]?.when ?? next + ((stride - (tick % stride)) % stride) * period
        const ratio = Math.max(0, Math.min(1, (now - last.when) / (end - last.when)))
        const angle = reduced.matches ? 0 : -33 * Math.cos((Math.PI * (last.step + ratio)) / parts)
        arm.current.setAttribute('transform', 'rotate(' + angle + ' 180 124)')
      }
      frame = requestAnimationFrame(draw)
    }
    schedule()
    const id = window.setInterval(schedule, 20)
    draw()
    const node = arm.current
    return () => {
      window.clearInterval(id)
      cancelAnimationFrame(frame)
      node?.removeAttribute('transform')
      setPulse(0)
      audio.stopClicks()
      audio.stopDrums()
    }
  }, [running, options.meter, parts, beats])
  const currentPulse = running ? pulse : 0
  return {
    pulse: currentPulse % meterGrid(options).total,
    arm,
    plan: barPlan(currentPulse, options),
  }
}

function TempoInput({ value, change }: { value: number; change: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="metro-number flex items-center justify-center gap-[18px]">
      <button
        className="border-line text-copper hover:bg-light h-11 w-11 rounded-full border"
        aria-label="减慢 1 BPM"
        disabled={value <= minBpm}
        onClick={() => change(value - 1)}
      >
        <Minus />
      </button>
      <div className="grid justify-items-center gap-0.5">
        <Input
          className="w-[142px] cursor-text border-0 bg-transparent p-0 text-center text-[64px] leading-[1.06] font-semibold tracking-[-0.025em] tabular-nums text-ink shadow-none outline-offset-0 max-[780px]:w-[116px] max-[780px]:text-[52px]"
          aria-label="每分钟拍数"
          inputMode="numeric"
          maxLength={3}
          value={draft ?? value}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => {
            if (draft) change(Number(draft))
            setDraft(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              setDraft(null)
              e.currentTarget.select()
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              setDraft(null)
              change(value + (e.key === 'ArrowUp' ? 1 : -1))
            }
          }}
        />
        <span className="text-gray text-[13px] font-semibold tracking-[0.12em]">BPM</span>
      </div>
      <button
        className="border-line text-copper hover:bg-light h-11 w-11 rounded-full border"
        aria-label="加快 1 BPM"
        disabled={value >= maxBpm}
        onClick={() => change(value + 1)}
      >
        <Plus />
      </button>
    </div>
  )
}

export function Metronome({
  options,
  update,
  running,
  setRunning,
  volume,
  setVolume,
  report,
  blocked,
}: Props) {
  const phone = usePhone()
  const [section, setSection] = useState<'节拍设置' | '音色与音量' | '节奏伴奏' | '进阶练习' | null>(null)
  const { bpm, meter, accent } = options
  const { beats, parts } = meterGrid(options)
  const { pulse, arm, plan } = useBeatClock(options, running)
  const taps = useRef<number[]>([])
  const [advanced, setAdvanced] = useState(options.ramp || options.gaps)
  const [tapping, setTapping] = useState(false)
  const tapTimeout = useRef<number>(0)
  const serial = useRef(0)
  const clickLevel = options.clickMuted ? 0 : options.clickVolume
  const isPattern = meter === '4/4' && parts === 2
  const change = (patch: Partial<MetronomeSettings>) => update({ ...options, ...patch })
  function speed(n: number) {
    change({ bpm: safeBpm(n), limit: Math.max(safeBpm(n), options.limit) })
  }
  function tap() {
    const result = tapTempo(taps.current, performance.now())
    taps.current = result.times
    setTapping(result.bpm === null)
    if (result.bpm !== null) speed(result.bpm)
    window.clearTimeout(tapTimeout.current)
    tapTimeout.current = window.setTimeout(() => setTapping(false), 2200)
  }
  async function selectSound(sound: ClickSound) {
    change({ sound })
    // 打拍过程中沿用原时钟，新的音色从下一次排音生效，不额外插入试听拍。
    if (running) return
    serial.current++
    if (!volume || !clickLevel) {
      audio.stopClicks()
      report(!volume ? '总音量已静音，请先恢复总音量。' : '节拍已静音，请先调高节拍音量。')
      return
    }
    try {
      await audio.previewClicks(sound, accent)
    } catch {
      report('无法试听，请检查浏览器的声音权限。')
    }
  }
  async function toggle() {
    const id = ++serial.current
    if (running) {
      setRunning(false)
      return
    }
    try {
      audio.stopClicks()
      audio.stopDrums()
      await audio.enable({ guitar: false, backing: true })
      if (id === serial.current && !document.hidden) setRunning(true)
    } catch {
      report('无法开启声音，请检查浏览器的声音权限。')
    }
  }
  useEffect(() => {
    if (blocked) {
      serial.current++
      audio.stopClicks()
    }
  }, [blocked])
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) {
        serial.current++
        audio.stopClicks()
        setRunning(false)
      }
    }
    document.addEventListener('visibilitychange', visibility)
    const serialRef = serial
    const timeoutRef = tapTimeout
    return () => {
      serialRef.current++
      audio.stopClicks()
      window.clearTimeout(timeoutRef.current)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [setRunning])
  const usingTab = useRef(false)
  useEffect(() => {
    function pointer() {
      usingTab.current = false
    }
    function key(e: KeyboardEvent) {
      if (
        blocked ||
        document.querySelector('[role="dialog"]') ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (e.key === 'Tab') usingTab.current = true
      if (e.code === 'Space') {
        if (usingTab.current && e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if (!e.repeat) void toggle()
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', pointer)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', pointer)
    }
  })
  const currentBeat = Math.floor(pulse / parts)
  const { mix } = useMix()
  const soundOptions = (
    <div className="metro-sound">
      <div className="sound-heading">
        <h3>节拍音色</h3>
        <small>
          {!volume
            ? '总音量已静音'
            : !clickLevel
              ? '节拍已静音'
              : running
                ? '随时切换，节奏不变'
                : '点选试听重拍和正拍'}
        </small>
      </div>
      <ClickChoices sound={options.sound} select={selectSound} />
      <div className="volume-setting">
        <button
          className="tool"
          aria-label={clickLevel ? '静音节拍' : '恢复节拍声音'}
          onClick={() =>
            change(
              clickLevel
                ? { clickMuted: true }
                : {
                    clickMuted: false,
                    clickVolume: options.clickVolume || defaultMetronome.clickVolume,
                  },
            )
          }
        >
          {clickLevel ? <Volume2 /> : <VolumeX />}
        </button>
        节拍音量
        <AppSlider
          label="节拍音量"
          min={0}
          max={100}
          value={clickLevel}
          onChange={(n) => change({ clickVolume: n, clickMuted: false })}
        />
        <span>{clickLevel}%</span>
      </div>
    </div>
  )
  const trainer = (
    <section className="card trainer-options">
      <div>
        <ToggleButton
          size="sm"
          variant="ghost"
          className="pill"
          isSelected={options.ramp}
          aria-pressed={options.ramp}
          onChange={() => change({ ramp: !options.ramp })}
        >
          自动提速　{options.ramp ? '已开' : '关闭'}
        </ToggleButton>
        <div className="trainer-line">
          每{' '}
          <Choice
            label="提速间隔"
            value={options.every}
            values={[1, 2, 4, 8]}
            set={(every) => change({ every })}
          />{' '}
          小节加{' '}
          <Choice
            label="每次增加速度"
            value={options.increment}
            values={[1, 2, 3, 5, 10]}
            set={(increment) => change({ increment })}
          />{' '}
          拍/分，最多
          <Choice
            label="目标速度"
            value={options.limit}
            values={[
              ...new Set(
                [bpm, options.limit, 60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 220, 240].filter(
                  (n) => n >= bpm,
                ),
              ),
            ].sort((a, b) => a - b)}
            set={(limit) => change({ limit })}
          />{' '}
          BPM
        </div>
        <small>
          {options.ramp && bpm === options.limit
            ? '调高目标速度，或降低起始速度。'
            : '先弹稳再加速，停止后回到起始速度。'}
        </small>
      </div>
      <div>
        <ToggleButton
          size="sm"
          variant="ghost"
          className="pill"
          isSelected={options.gaps}
          aria-pressed={options.gaps}
          onChange={() => change({ gaps: !options.gaps })}
        >
          静音小节　{options.gaps ? '已开' : '关闭'}
        </ToggleButton>
        <div className="trainer-line">
          响{' '}
          <Choice
            label="有声小节"
            value={options.audible}
            values={[1, 2, 3, 4, 8]}
            set={(audible) => change({ audible })}
          />{' '}
          小节，默数{' '}
          <Choice
            label="静音小节"
            value={options.silent}
            values={[1, 2, 3, 4]}
            set={(silent) => change({ silent })}
          />{' '}
          小节
        </div>
        <small>静音时拍点照常走。听听声音回来时能否对齐。</small>
      </div>
    </section>
  )
  const volumeOptions = (
    <>
      {' '}
      <div className="volume-setting">
        <button
          className="tool"
          aria-label={volume ? '静音' : '恢复声音'}
          onClick={() => setVolume(volume ? 0 : 78)}
        >
          {volume ? <Volume2 /> : <VolumeX />}
        </button>
        总音量
        <AppSlider label="总音量" min={0} max={100} value={volume} onChange={setVolume} />
        <span>{volume}%</span>
      </div>
      <p className="text-gray mt-1 text-[13px] leading-[1.6]">
        总音量控制吉他、节拍和伴奏。静音节拍后可只听伴奏。
      </p>
    </>
  )
  const settings = (
    <section className="card metro-settings flex flex-col justify-between px-[clamp(20px,2.5vw,34px)] pt-[25px] pb-3.5 max-[780px]:mt-3.5 max-[780px]:p-[18px]">
      <h2>
        <SlidersHorizontal />
        节拍设置
      </h2>
      <div className="metro-choice mt-[18px] max-[780px]:mt-[15px]">
        <h3 className="mb-2.5 text-[15px] font-[550]">拍号</h3>
        <div className="flex gap-2" role="group" aria-label="拍号">
          {signatures.map((m) => (
            <button
              className="aria-pressed:text-copper aria-pressed:bg-tint hover:not-disabled:text-copper h-[41px] flex-1 rounded-[9px] border border-transparent bg-panel text-[15px] font-[550] hover:not-disabled:border-copper-rim aria-pressed:border-copper-rim"
              key={m}
              aria-pressed={meter === m}
              onClick={() => change({ meter: m })}
            >
              {m}
            </button>
          ))}
        </div>
        <p className="text-gray mt-2 text-[13px] leading-[1.65]">
          {meter === '6/8'
            ? '每小节数两大拍，每大拍有三个八分音符。BPM 按大拍算。'
            : '每小节 ' + beats + ' 拍，四分音符为一拍。'}
        </p>
      </div>
      <div className="metro-choice mt-[18px] max-[780px]:mt-[15px]">
        <h3 className="mb-2.5 text-[15px] font-[550]">每拍打几下</h3>
        <div className="flex gap-2" role="group" aria-label="每拍打几下">
          {[1, 2, 3, 4].map((n) => (
            <button
              className="aria-pressed:text-copper aria-pressed:bg-tint hover:not-disabled:text-copper h-[41px] flex-1 rounded-[9px] border border-transparent bg-panel text-[15px] font-[550] hover:not-disabled:border-copper-rim aria-pressed:border-copper-rim"
              key={n}
              disabled={meter === '6/8' && n !== 3}
              aria-pressed={parts === n}
              onClick={() => change({ division: n })}
            >
              {n} 下
            </button>
          ))}
        </div>
        <p className="text-gray mt-2 text-[13px] leading-[1.65]">
          {
            [
              '',
              '只听正拍，适合先跟着数拍。',
              '数「1 和 2 和」，每个「和」轻响一下。',
              '把一拍均分成三下，第一下跟着正拍。',
              '把一拍均分成四下，第一下跟着正拍。',
            ][parts]
          }
        </p>
      </div>
      <Switch
        title="第一拍重音"
        subtitle="用更明亮、更响的一拍提示新小节。"
        value={accent}
        update={(v) => change({ accent: v })}
      />
      {!phone && (
        <>
          <Accompaniment standalone collapsible />
          {volumeOptions}
        </>
      )}
    </section>
  )

  return (
    <div className="metronome mx-auto mt-[clamp(22px,4vh,40px)] mb-11 w-[min(92vw,990px)] tabular-nums max-[780px]:mt-[18px] max-[780px]:flex max-[780px]:w-[var(--shell)] max-[780px]:max-w-[550px] max-[780px]:flex-col">
      <div className="page-intro mb-[22px] max-[780px]:mb-4">
        <MetronomeIcon />
        <div>
          <h1>节拍器</h1>
          <p>先听一小节，再跟着亮起的拍子拨弦。</p>
        </div>
      </div>
      <div className="metro-layout grid grid-cols-[1.18fr_1fr] gap-5 max-[780px]:contents">
        <section className="card metro-main flex flex-col overflow-hidden">
          <div className="metro-face flex justify-center pt-[15px] max-[780px]:pt-2.5">
            <svg
              className="pendulum h-[clamp(108px,16vh,148px)] w-full max-[780px]:h-24"
              viewBox="0 0 360 146"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="metronome-walnut" x1="0" y1="0" x2="1" y2=".25">
                  <stop stopColor="#603924" />
                  <stop offset=".28" stopColor="#99623e" />
                  <stop offset=".72" stopColor="#834b30" />
                  <stop offset="1" stopColor="#573421" />
                </linearGradient>
              </defs>
              <path d="M35 128Q57 93 91 105T155 107Q224 71 256 96T325 128" fill="#e8e0d4" />
              <path d="M14 129Q77 85 142 125Q214 132 244 111T346 129" fill="#ded4c5" />
              <path d="M52 129H308" stroke="#ccb69b" strokeWidth="1.8" strokeLinecap="round" />
              {Array.from({ length: 39 }, (_, i) => (
                <path
                  key={i}
                  transform={'rotate(' + (i - 19) * 3 + ' 180 124)'}
                  d={'M180 8v' + ((i - 19) % 3 === 0 ? 11 : 5)}
                  stroke={Math.abs(i - 19) === 11 ? '#b36233' : '#938373'}
                  strokeWidth={Math.abs(i - 19) === 11 ? 3 : 1.6}
                  strokeLinecap="round"
                />
              ))}
              <path d="M112 126L150 40Q152 34 159 34H201Q208 34 210 40L248 126Z" fill="#513124" />
              <path
                d="M119 124L155 42Q156 39 161 39H199Q204 39 205 42L241 124Z"
                fill="url(#metronome-walnut)"
              />
              <path d="M155 117L166 43H194L205 117Z" fill="#312928" />
              {Array.from({ length: 9 }, (_, i) => (
                <path
                  key={i}
                  d={'M158 ' + (54 + i * 7) + 'h44'}
                  stroke="#f4e6cc"
                  opacity=".6"
                  strokeWidth="1.4"
                  strokeDasharray={i % 2 ? '3 3' : '8 2'}
                />
              ))}
              <rect x="107" y="120" width="146" height="11" rx="5" fill="#342722" />
              <g ref={arm}>
                <path d="M180 124V12" stroke="#614226" strokeWidth="6" strokeLinecap="round" />
                <path d="M179.5 124V12" stroke="#ffd99c" strokeWidth="3" strokeLinecap="round" />
                <rect x="168" y="34" width="24" height="18" rx="4" fill="#744223" />
                <rect x="168" y="33" width="24" height="15" rx="4" fill="#c68b45" />
                <path d="M173 37h14" stroke="#f9d69d" strokeWidth="2" strokeLinecap="round" />
              </g>
              <circle cx="180" cy="124" r="10" fill="#784f2a" />
              <circle cx="180" cy="123" r="8" fill="#ebc08b" />
              <circle cx="180" cy="123" r="3" fill="#965c25" />
            </svg>
          </div>
          <div className="metro-body m-auto grid w-full max-w-[510px] gap-[15px] px-[8%] pb-6 max-[780px]:gap-2.5 max-[780px]:px-[6%] max-[780px]:pb-[18px]">
            <div
              className="beat-indicators flex justify-center gap-3 px-1.5 max-[780px]:gap-2 max-[780px]:px-0"
              role="group"
              aria-label="小节拍点"
            >
              {Array.from({ length: beats }, (_, i) => {
                const strong = i === 0 && accent
                const active = running && i === currentBeat
                return (
                  <div
                    key={i}
                    className={cn(
                      'pulse-group flex h-14 max-w-24 flex-1 flex-col items-center justify-center gap-[5px] rounded-xl max-[780px]:h-12',
                      strong
                        ? active
                          ? 'bg-orange text-white'
                          : 'bg-[#fff0e3] text-orange'
                        : active
                          ? 'bg-action text-white'
                          : 'bg-paper text-gray',
                    )}
                    aria-current={active ? 'step' : undefined}
                  >
                    <b className="text-[22px] leading-[1.05] max-[780px]:text-[18px]">{i + 1}</b>
                    {parts > 1 && (
                      <div className="flex gap-[5px] max-[365px]:gap-[3px]">
                        {Array.from({ length: parts }, (_, j) => {
                          const lit = running && i * parts + j === pulse
                          return (
                            <i
                              key={j}
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                active ? (lit ? 'bg-white' : 'bg-white/32') : 'bg-line',
                              )}
                            />
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            {(options.gaps || options.ramp) && (
              <div className={'live-tempo' + (plan.quiet ? ' quiet' : '')}>
                {running
                  ? '第 ' +
                    (plan.bar + 1) +
                    ' 小节  ·  ' +
                    (plan.quiet ? '默数' : '有声') +
                    (options.ramp ? '  ·  起始 ' + bpm + ' BPM' : '')
                  : '从 ' + bpm + ' BPM 开始'}
              </div>
            )}
            {running && options.ramp ? (
              <div className="metro-number flex items-center justify-center gap-[18px]">
                <div className="grid justify-items-center gap-0.5">
                  <output
                    className="w-[142px] bg-none p-0 text-center text-[64px] leading-[1.06] font-semibold tracking-[-0.025em] tabular-nums text-ink max-[780px]:w-[116px] max-[780px]:text-[52px]"
                    aria-label="当前速度"
                  >
                    {plan.bpm}
                  </output>
                  <span className="text-gray text-[13px] font-semibold tracking-[0.12em]">BPM</span>
                </div>
              </div>
            ) : (
              <TempoInput value={bpm} change={speed} />
            )}
            <div className="metro-range flex items-center justify-between gap-[13px] text-[13px] text-gray">
              <span>{minBpm}</span>
              <AppSlider label="节拍器速度" min={minBpm} max={maxBpm} value={bpm} onChange={speed} />
              <span>{maxBpm}</span>
            </div>
            <div className="metro-actions flex items-center justify-between gap-3">
              <Button
                variant="primary"
                className="primary h-12 flex-[1.35] text-[15px] max-[780px]:h-[43px] max-[780px]:px-[9px] max-[780px]:text-[14px] [&_svg]:w-4 [&_svg]:fill-current"
                onPress={toggle}
              >
                {running ? (
                  <>
                    <Square />
                    停止打拍
                  </>
                ) : (
                  <>
                    <Play />
                    开始打拍
                  </>
                )}
              </Button>
              <button
                className="mark h-12 flex-1 text-[15px] max-[780px]:h-[43px] max-[780px]:px-[9px] max-[780px]:text-[14px]"
                aria-label="点按测速"
                title="按想要的速度连点几次"
                onClick={tap}
              >
                <Hand />
                {tapping ? '再点一下' : '点按测速'}
              </button>
            </div>
            {!phone && soundOptions}
          </div>
        </section>
        {phone ? (
          <div className="phone-metro">
            {(
              [
                ['节拍设置', meter + ' · 每拍 ' + parts + ' 下'],
                ['音色与音量', options.sound + ' · ' + clickLevel + '%'],
                ['节奏伴奏', mix.enabled ? mix.style : '关闭'],
                ['进阶练习', options.ramp || options.gaps ? '已开启' : '提速 / 静音小节'],
              ] as const
            ).map(([label, value]) => (
              <button key={label} onClick={() => setSection(label)}>
                {label}
                <small>{value}</small>
              </button>
            ))}
            {section && (
              <Sheet title={section} close={() => setSection(null)} className="phone-metro-sheet">
                {section === '节拍设置' ? (
                  settings
                ) : section === '进阶练习' ? (
                  trainer
                ) : section === '节奏伴奏' ? (
                  <Accompaniment standalone />
                ) : (
                  <>
                    {soundOptions}
                    {volumeOptions}
                  </>
                )}
              </Sheet>
            )}
          </div>
        ) : (
          settings
        )}
      </div>
      {!phone && (
        <details
          className="advanced-tempo"
          open={advanced}
          onToggle={(e) => setAdvanced(e.currentTarget.open)}
        >
          <summary>
            进阶练习
            <span>
              自动提速　{options.ramp ? '已开' : '关闭'}　　 静音小节　{options.gaps ? '已开' : '关闭'}
            </span>
          </summary>
          {trainer}
        </details>
      )}
      <section className="card arp mt-5 px-7 pt-[19px] pb-[22px] max-[780px]:mt-3.5 max-[780px]:p-[15px]">
        <div className="arp-head flex min-h-[34px] items-center justify-between">
          <h2 className="max-[780px]:text-[15px] max-[365px]:[&_svg]:hidden">
            <Guitar />
            右手练习 · 53231343
          </h2>
          {!isPattern && (
            <button
              className="mark bg-tint hover:border-copper h-[34px] border-transparent px-3 text-[13px] max-[780px]:px-1.5 max-[780px]:text-[12px]"
              onClick={() => change({ meter: '4/4', division: 2 })}
            >
              练 53231343
            </button>
          )}
        </div>
        <p className="mt-1 mb-[13px] text-[14px] leading-[1.6] text-gray max-[780px]:text-[13px]">
          {isPattern
            ? '跟着弦号弹，拇指先拨 5 弦，第 4 拍换到 4 弦。'
            : '切到 4/4 拍，每拍弹两根弦。保留当前速度。'}
        </p>
        <div className="arp-steps flex items-center justify-between gap-2 max-[780px]:gap-[3px]">
          {Array.from('53231343', (s, i) => {
            const current = isPattern && running && i === pulse
            const even = i % 2 === 1
            return (
              <div
                key={i}
                className={cn(
                  'flex-1 rounded-[10px] py-2 text-center',
                  even && i < 7 && 'mr-[9px] max-[780px]:mr-[3px]',
                  current
                    ? 'bg-[#ffebdb] text-[#b84e1c] shadow-[inset_0_0_0_1px_#ec935c]'
                    : even
                      ? 'bg-paper text-ink'
                      : 'bg-light text-ink',
                )}
                aria-current={current ? 'step' : undefined}
              >
                <small
                  className={cn(
                    'mb-[3px] block text-[13px] leading-[18px]',
                    current ? 'text-inherit' : 'text-gray',
                  )}
                >
                  {even ? '和' : 1 + i / 2}
                </small>
                <b className="text-[19px] font-[650]">{s}</b>
                <span className="ml-[3px] text-[12px] max-[780px]:hidden">弦</span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function Choice({
  label,
  value,
  values,
  set,
}: {
  label: string
  value: number
  values: number[]
  set: (n: number) => void
}) {
  return (
    <AppSelect
      label={label}
      value={String(value)}
      compact
      onChange={(val) => set(+val)}
      options={values.map((v) => ({ value: String(v), label: String(v) }))}
    />
  )
}
