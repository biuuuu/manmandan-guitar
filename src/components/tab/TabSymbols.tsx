import { values, type Beam, type Duration, type NotatedNote } from '../../lib/notation'

// 符干从最高的音向下穿过谱线。第二、第三道符杠分别区分十六分和三十二分音符。
export function Stem({
  duration,
  beam,
  beam16,
  beam32,
}: {
  duration: Duration
  beam?: Beam
  beam16?: NotatedNote['beam16']
  beam32?: NotatedNote['beam16']
}) {
  if (duration === 8) return null
  return (
    <>
      <span aria-hidden className={'rhythm-stem' + (duration === 4 || duration === 6 ? ' half' : '')} />
      {(beam === 'start' || beam === 'middle') && <span aria-hidden className="tab-beam" />}
      {beam16 === 'start' && <span aria-hidden className="tab-beam secondary" />}
      {beam16 === 'left' && <span aria-hidden className="tab-beam secondary stub-left" />}
      {beam16 === 'right' && <span aria-hidden className="tab-beam secondary stub-right" />}
      {beam32 === 'start' && <span aria-hidden className="tab-beam tertiary" />}
      {beam32 === 'left' && <span aria-hidden className="tab-beam tertiary stub-left" />}
      {beam32 === 'right' && <span aria-hidden className="tab-beam tertiary stub-right" />}
      {beam === 'flag' && (
        <svg aria-hidden className="tab-flag" viewBox="0 0 13 21">
          <path d="M0 21 C2 15 13 13 9 0 C17 13 5 18 1 21Z" />
          {beam16 === 'flag' && <path d="M0 15 C2 9 13 7 9 -4 C17 7 5 12 1 15Z" />}
          {beam32 === 'flag' && <path d="M0 9 C2 3 13 1 9 -10 C17 1 5 6 1 9Z" />}
        </svg>
      )}
    </>
  )
}

export function ArpWave() {
  return (
    <span aria-hidden className="tab-arp">
      <svg viewBox="0 0 10 40" preserveAspectRatio="none">
        <path
          d="M5 39 Q1 35 5 31 Q9 27 5 23 Q1 19 5 15 Q9 11 5 7 Q3 5 5 2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

export function StrumArrow({ up = false }: { up?: boolean }) {
  return <span aria-hidden className={'tab-strum' + (up ? ' up' : '')} />
}

export function RestMark({ duration }: { duration: Duration }) {
  if (duration <= 1.5) {
    const hooks = duration === 0.25 ? [6, 13, 20] : duration === 0.5 ? [9, 17] : [13]
    return (
      <svg aria-hidden className="tab-rest-svg" viewBox="0 0 14 28">
        <path d="M12 6 5 26" stroke="currentColor" strokeWidth="1.8" />
        {hooks.map((y) => (
          <path
            key={y}
            d={`M3 ${y - 2} C0 ${y - 2} 1 ${y + 6} 11 ${y - 1}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        ))}
      </svg>
    )
  }
  return duration >= 4 ? (
    <svg aria-hidden className="tab-rest-svg half" viewBox="0 0 18 10">
      <rect x="2" y="2" width="14" height="5" rx="1" fill="currentColor" />
    </svg>
  ) : (
    <svg aria-hidden className="tab-rest-svg" viewBox="0 0 14 28">
      <path
        d="M5 3 L10 9 L5 14 L10 20 C8 19 6 19 5 21 C4 23 6 25 8 26"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Tie() {
  return (
    <svg aria-hidden className="tab-tie" viewBox="0 0 100 12" preserveAspectRatio="none">
      <path d="M0 0 Q50 19 100 0 Q50 12 0 0Z" />
    </svg>
  )
}

// 读谱图例沿用谱面本身的符号，避免与通用乐谱字体的二分音符写法混淆。
export function RhythmKey() {
  return (
    <div className="rhythm-key">
      {([2, 1, 0.5, 4, 8, 1.5, 3, 6] as const).map((d) => (
        <div key={d}>
          <span className="key-symbol" aria-hidden>
            <span className="tab-number">0</span>
            <Stem
              duration={d}
              beam={d === 1 || d === 0.5 ? 'start' : undefined}
              beam16={d === 0.5 ? 'start' : undefined}
            />
            {(d === 1 || d === 0.5) && (
              <span className="key-second">
                <span className="tab-number">0</span>
                <Stem
                  duration={d}
                  beam={d === 0.5 ? 'end' : undefined}
                  beam16={d === 0.5 ? 'end' : undefined}
                />
              </span>
            )}
            {(d === 1.5 || d === 3 || d === 6) && <span className="tab-dot" />}
          </span>
          <span>
            {values[d].name}
            <small>
              {d === 1 || d === 0.5 ? '每音' : ''}
              {values[d].beats}
            </small>
          </span>
        </div>
      ))}
    </div>
  )
}
