import { RqEx } from './errors'

export type ParamSource = Record<string, any> | URLSearchParams | undefined | null

export function paramRaw(source: any, name: string): any {
  if (!source) return undefined
  if (source instanceof URLSearchParams) {
    const v = source.get(name)
    return v === null ? undefined : v
  }
  if (typeof source.get === 'function' && name in source) {
    // FormData
    const list = source.getAll?.(name)
    if (list && list.length > 1) return list
    return source.get(name)
  }
  // 大小写不敏感回退
  if (name in source) return source[name]
  const lower = name.toLowerCase()
  for (const key of Object.keys(source)) {
    if (key.toLowerCase() === lower) return source[key]
  }
  return undefined
}

export function getStr(source: any, name: string): string | undefined {
  const v = paramRaw(source, name)
  if (v === undefined || v === null) return undefined
  if (typeof v === 'string') return v
  return String(v)
}

export function getOptStr(source: any, name: string): string | null {
  const v = getStr(source, name)
  return v === undefined ? null : v
}

export function getInt(source: any, name: string, defaultValue?: number): number {
  const v = getStr(source, name)
  if (v === undefined || v === '') {
    if (defaultValue !== undefined) return defaultValue
    throw new RqEx(`缺少参数 ${name}`)
  }
  const n = Number(v)
  if (!Number.isFinite(n)) throw new RqEx(`参数 ${name} 不是数字`)
  return Math.trunc(n)
}

export function getOptInt(source: any, name: string): number | undefined {
  const v = getStr(source, name)
  if (v === undefined || v === '') return undefined
  const n = Number(v)
  if (!Number.isFinite(n)) throw new RqEx(`参数 ${name} 不是数字`)
  return Math.trunc(n)
}

export function getBool(source: any, name: string, defaultValue?: boolean): boolean {
  const v = getStr(source, name)
  if (v === undefined || v === '') {
    if (defaultValue !== undefined) return defaultValue
    throw new RqEx(`缺少参数 ${name}`)
  }
  const s = v.toLowerCase()
  if (s === 'true' || s === '1') return true
  if (s === 'false' || s === '0') return false
  throw new RqEx(`参数 ${name} 不是布尔值`)
}

export function getOptBool(source: any, name: string): boolean | undefined {
  const v = getStr(source, name)
  if (v === undefined || v === '') return undefined
  const s = v.toLowerCase()
  if (s === 'true' || s === '1') return true
  if (s === 'false' || s === '0') return false
  return undefined
}

export function getList<T = any>(source: any, name: string): T[] {
  const v = paramRaw(source, name)
  if (v === undefined || v === null) return []
  if (Array.isArray(v)) return v
  return [v]
}

export function getJsonList<T = any>(source: any, name: string): T[] {
  const v = paramRaw(source, name)
  if (Array.isArray(v)) return v
  if (typeof v === 'string') {
    if (name === '' || v === '') return []
    try {
      const parsed = JSON.parse(v)
      if (Array.isArray(parsed)) return parsed
    } catch { /* ignore */ }
  }
  return []
}

export async function getFile(source: any, name: string): Promise<File | null> {
  if (!source) return null
  let v = typeof source.get === 'function' ? source.get(name) : source[name]
  if (v === undefined || v === null) return null
  if (typeof File !== 'undefined' && v instanceof File) return v
  if (typeof Blob !== 'undefined' && v instanceof Blob) {
    return new File([v], (v as any).name ?? name)
  }
  return null
}

export function clampInt(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

/** 把 Elysia 解析出的请求体（FormData/URLSearchParams/JSON）统一为普通对象，兼容表单提交 */
export function bodyToPlainObject(body: any): any {
  if (body instanceof FormData) {
    const obj: any = {}
    for (const [k, v] of body.entries()) {
      if (k in obj) obj[k] = Array.isArray(obj[k]) ? [...obj[k], v] : [obj[k], v]
      else obj[k] = v
    }
    return obj
  }
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
    const obj: any = {}
    for (const [k, v] of body.entries()) {
      if (k in obj) obj[k] = Array.isArray(obj[k]) ? [...obj[k], v] : [obj[k], v]
      else obj[k] = v
    }
    return obj
  }
  return body ?? {}
}
