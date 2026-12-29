import { Slider } from '@heroui/react'
import { cn } from '../../lib/cn'

type Props = {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  className?: string
  trackClassName?: string
}

// 统一封装 HeroUI v3 Slider，替代各处重复的原生 input[type="range"] 与手动填充逻辑。
export function AppSlider({ label, value, min, max, onChange, className, trackClassName }: Props) {
  return (
    <Slider
      aria-label={label}
      minValue={min}
      maxValue={max}
      value={value}
      onChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      className={cn('min-w-[70px] flex-1', className)}
    >
      <Slider.Track className={cn('h-2 rounded-full', trackClassName)}>
        <Slider.Fill />
        <Slider.Thumb className="h-[18px] w-[18px]" />
      </Slider.Track>
    </Slider>
  )
}
