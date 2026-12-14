function pad(n: number, len = 2) {
  return String(n).padStart(len, '0')
}

/** 按 C# DateTime.ToString("yyyy-MM-dd HH:mm") 输出本地时间 */
export function formatTime(date: Date | string | null | undefined, fmt = 'yyyy-MM-dd HH:mm'): string {
  const d = toDate(date)
  if (!d) return ''
  const yyyy = d.getFullYear()
  const MM = pad(d.getMonth() + 1)
  const dd = pad(d.getDate())
  const HH = pad(d.getHours())
  const mm = pad(d.getMinutes())
  const ss = pad(d.getSeconds())
  const fff = pad(d.getMilliseconds(), 3)
  return fmt
    .replace('yyyy', String(yyyy))
    .replace('MM', MM)
    .replace('dd', dd)
    .replace('HH', HH)
    .replace('mm', mm)
    .replace('ss', ss)
    .replace('fff', fff)
}

/** EF Core SQLite 风格的完整时间文本（本地时间） */
export function nowText(d: Date = new Date()): string {
  return `${formatTime(d, 'yyyy-MM-dd HH:mm:ss')}.${pad(d.getMilliseconds(), 3)}`
}

export const MIN_DATE_TEXT = '0001-01-01 00:00:00'

export function toDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null
  if (value instanceof Date) return value
  if (!value) return null
  // 兼容 "yyyy-MM-dd HH:mm:ss.fffffff" 与 ISO
  const s = value.includes('T') ? value : value.replace(' ', 'T')
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) {
    // 尝试截断超过 3 位的小数秒
    const cleaned = value.replace(/(\.\d{3})\d+/, '$1').replace(' ', 'T')
    const d2 = new Date(cleaned)
    return Number.isNaN(d2.getTime()) ? null : d2
  }
  return d
}

export function isWithinMinutes(time: string | null | undefined, minutes: number): boolean {
  const d = toDate(time)
  if (!d) return false
  return Date.now() - d.getTime() < minutes * 60 * 1000
}

export function unixMillis(time: string | Date): number {
  const d = toDate(time)
  return d ? d.getTime() : 0
}
