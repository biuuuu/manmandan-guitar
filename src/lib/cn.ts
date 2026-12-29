import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

// 合并条件类名并解决 Tailwind 工具类冲突，便于组件逐步迁向 Tailwind。
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
