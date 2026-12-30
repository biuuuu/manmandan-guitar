import { memo } from 'react'

export function Brand() {
  return (
    <svg viewBox="0 0 64 64" width="32" height="32" aria-hidden="true">
      <defs>
        <linearGradient id="mmd-brand-pick" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7a3b28" />
          <stop offset="100%" stopColor="#4d2216" />
        </linearGradient>
      </defs>
      <path
        d="M32 5C47.5 5 57.5 11.5 57.5 23.2C57.5 36.4 43.2 51.6 34.8 58.3Q32 60.5 29.2 58.3C20.8 51.6 6.5 36.4 6.5 23.2C6.5 11.5 16.5 5 32 5Z"
        fill="url(#mmd-brand-pick)"
      />
      <g transform="translate(32 30.2) rotate(-32)">
        <path d="M-9.8-2.8A9.8 9.8 0 0 1 9.8-2.8Z" fill="#efa85c" />
        <line
          x1="-13.6"
          y1="1.4"
          x2="13.6"
          y2="1.4"
          stroke="#fff9f0"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        <path
          d="M-11.4 7.3Q0 5.7 11.4 7.3"
          fill="none"
          stroke="#fff9f0"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        <line
          x1="-8.2"
          y1="13.2"
          x2="8.2"
          y2="13.2"
          stroke="#fff9f0"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}

// 路线卡插画采用矢量图形，在不同屏幕尺寸和离线页面里都保持清晰。
export const CourseArt = memo(function CourseArt() {
  return (
    <svg className="course-art" viewBox="0 0 300 142" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="mist" x1="0" x2="1" y1="0" y2=".6">
          <stop stopColor="#f8efe1" />
          <stop offset="1" stopColor="#e9e2dc" />
        </linearGradient>
        <linearGradient id="cedar" x2=".85" y2=".45">
          <stop stopColor="#ffcf76" />
          <stop offset="1" stopColor="#efa84e" />
        </linearGradient>
      </defs>
      <path fill="url(#mist)" d="M0 0h300v142H0z" />
      <circle cx="238" cy="66" r="42" fill="#fff5cf" />
      <path d="M99 118Q160 91 189 89T245 72T306 60V150H0Z" fill="#dfd0bf" />
      <path d="M0 136Q60 132 121 107Q149 95 195 106Q247 109 312 73V150H0Z" fill="#c9b59e" />
      <path d="M90 147Q180 133 234 111T306 94V150Z" fill="#9e9288" />
      <path d="M152 101q-4-8-9-14q7 13 10 28m0-14q5-19 7-21" stroke="#76695e" fill="none" strokeWidth="1.5" />
      <path
        d="M154 106Q135 90 135 79Q150 80 154 106M154 103Q151 78 164 73Q167 84 154 103M152 114Q133 112 127 101Q141 98 152 114"
        fill="#b19b86"
      />
      <g transform="translate(212 78) rotate(27)">
        <path d="M-4 -65h9v39h-9z" fill="#70452d" />
        <path d="M-5-77H6l-1 17h-9Z" fill="#804d30" />
        {[-73, -68, -63].map((y) => (
          <path
            key={y}
            d={'M-7 ' + y + 'h2m10 0h2'}
            stroke="#694a39"
            strokeWidth="2.9"
            strokeLinecap="round"
          />
        ))}
        <path
          d="M0-33C-19-34-24-23-21-10C-16 5-37 8-34 30C-31 58 30 57 33 29C36 7 17 6 20-10C23-25 15-33 0-33Z"
          fill="#a95e2c"
          transform="translate(-5.3,1.2)"
        />
        <path
          d="M0-33C-19-34-24-23-21-10C-16 5-37 8-34 30C-31 58 30 57 33 29C36 7 17 6 20-10C23-25 15-33 0-33Z"
          fill="url(#cedar)"
          stroke="#935427"
          strokeWidth="1.3"
        />
        <path d="M-4-59H4L6-8H-6Z" fill="#4a352a" />
        {[-53, -46, -39, -33, -28, -23, -18, -13].map((y) => (
          <path d={'M-4.7 ' + y + 'h9.4'} key={y} stroke="#d89859" strokeWidth=".8" />
        ))}
        <circle r="11.8" cy="7.5" stroke="#a56938" strokeWidth="1.1" fill="#ffe4a0" />
        <circle r="9.7" cy="7.5" fill="#473123" />
        <path d="M14 1q14 20-3 24q-4 0-6-3q11-6 9-21" fill="#863f21" />
        <rect x="-11" y="28" width="22" height="4.5" rx="1" fill="#663b22" />
        {[-2.3, 0, 2.3].map((x) => (
          <path d={'M' + x + ' -66v96'} key={x} stroke="#fff4cf" strokeWidth=".52" />
        ))}
      </g>
      <path
        d="M235 144Q250 90 274 84Q275 111 235 144M247 136Q277 104 298 111Q289 132 247 136"
        fill="#766964"
      />
      <path d="M246 141Q273 110 312 128V148H153Q183 120 246 141" fill="#50555c" />
      <path
        d="M212 146Q178 122 140 139M155 146Q179 122 191 128"
        stroke="#877367"
        strokeWidth="9"
        fill="none"
      />
      <g fill="#69534a" transform="translate(176 37) rotate(-16)">
        <ellipse rx="4.5" ry="3.2" transform="rotate(-14)" />
        <path d="M3 0v-16q8 3 7 8l-5-3V0Z" />
      </g>
      <g transform="translate(274 55) rotate(22) scale(.76)" fill="#946549">
        <ellipse rx="4.4" ry="3" />
        <ellipse cx="14" cy="-5" rx="4.4" ry="3" />
        <path d="M3 0v-16l15-5v16h-2v-12L5-13V0Z" />
      </g>
      <path d="m203 43 1.7 5.3L210 50l-5.3 1.7L203 57l-1.7-5.3L196 50l5.3-1.7Z" fill="#fff" />
      <path d="m284 17 1.5 4.5L290 23l-4.5 1.5L284 29l-1.5-4.5L278 23l4.5-1.5Z" fill="#f7bc5b" />
    </svg>
  )
})

export function MetronomeIcon() {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 3h3l5.5 18h-16L9 3h2M6 16h11M12 16l8-13m-4 3 3 2" />
    </svg>
  )
}
