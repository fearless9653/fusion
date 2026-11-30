import en from '@/locales/en.json'
import zhCN from '@/locales/zh-CN.json'
import { resolveInitialLocale } from '@/shared/ui/locale'

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values[name]
    return value === undefined ? `{${name}}` : String(value)
  })
}

/** Default custom-layout name in the active UI locale. */
export function defaultCustomLayoutName(rows?: number, cols?: number): string {
  const catalog = resolveInitialLocale() === 'en' ? en.customLayout : zhCN.customLayout
  if (typeof rows === 'number' && typeof cols === 'number') {
    return interpolate(catalog.defaultNameWithGrid, { rows, cols })
  }
  return catalog.defaultName
}
