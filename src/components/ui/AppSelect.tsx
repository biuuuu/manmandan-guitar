import { ListBox, Select } from '@heroui/react'
import { cn } from '../../lib/cn'

export type SelectOption = {
  value: string
  label: string
  disabled?: boolean
}

const EMPTY_KEY = '__empty__'
const encode = (v: string) => (v === '' ? EMPTY_KEY : v)
const decode = (k: string) => (k === EMPTY_KEY ? '' : k)

type Props = {
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  compact?: boolean
  className?: string
  triggerClassName?: string
  popoverClassName?: string
}

// 统一封装 HeroUI v3 Select，替代原生 <select>，并兼容空字符串选项值。
export function AppSelect({
  label,
  value,
  options,
  onChange,
  compact = false,
  className,
  triggerClassName,
  popoverClassName,
}: Props) {
  return (
    <Select
      aria-label={label}
      selectedKey={encode(value)}
      onSelectionChange={(key) => {
        if (key !== null) onChange(decode(String(key)))
      }}
      className={cn(compact ? 'inline-flex w-auto align-middle' : 'w-full', className)}
      variant="secondary"
    >
      <Select.Trigger
        className={cn(
          compact
            ? 'bg-surface border-border h-8 min-h-0 min-w-[64px] items-center rounded-lg border py-0 ps-2.5 pe-7 text-[14px] font-medium shadow-none'
            : 'bg-surface border-border h-9 min-h-0 items-center rounded-[10px] border py-0 ps-3 pe-7 text-[14px] shadow-none',
          triggerClassName,
        )}
      >
        <Select.Value className="truncate whitespace-nowrap" />
        <Select.Indicator className="text-muted shrink-0" />
      </Select.Trigger>
      <Select.Popover className={cn('min-w-[var(--trigger-width)] rounded-xl shadow-lg', popoverClassName)}>
        <ListBox className={cn(popoverClassName && 'max-h-[220px] overflow-y-auto')}>
          {options.map((opt) => (
            <ListBox.Item
              key={encode(opt.value)}
              id={encode(opt.value)}
              textValue={opt.label}
              isDisabled={opt.disabled}
              className="rounded-lg text-[14px]"
            >
              {opt.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  )
}
