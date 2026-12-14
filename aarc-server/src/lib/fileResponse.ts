import fs from 'node:fs'
import path from 'node:path'

export interface ServeFileOptions {
  contentType?: string
  etag?: string
  lastModified?: string | number | Date
  cacheControl?: string
  attachmentFileName?: string
}

export function contentTypeByExt(fileName: string, map?: Record<string, string>): string {
  const ext = path.extname(fileName).toLowerCase()
  const defaults: Record<string, string> = {
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.html': 'text/html',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    ...(map ?? {}),
  }
  return defaults[ext] ?? 'application/octet-stream'
}

export function serveFile(request: Request, filePath: string, opts: ServeFileOptions = {}): Response {
  let stat: fs.Stats
  try {
    stat = fs.statSync(filePath)
    if (!stat.isFile()) return new Response('Not Found', { status: 404 })
  } catch {
    return new Response('Not Found', { status: 404 })
  }
  const contentType = opts.contentType ?? contentTypeByExt(filePath)
  const headers = new Headers()
  headers.set('content-type', contentType)
  headers.set('accept-ranges', 'bytes')
  if (opts.cacheControl) headers.set('cache-control', opts.cacheControl)
  if (opts.etag) headers.set('etag', opts.etag)
  if (opts.attachmentFileName) {
    headers.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(opts.attachmentFileName)}`)
  }
  const lastModifiedMs = opts.lastModified ? new Date(opts.lastModified).getTime() : Math.floor(stat.mtimeMs)
  if (!Number.isNaN(lastModifiedMs)) headers.set('last-modified', new Date(lastModifiedMs).toUTCString())

  // 条件请求
  const inm = request.headers.get('if-none-match')
  if (opts.etag && inm && inm.split(',').map(s => s.trim()).includes(opts.etag)) {
    headers.delete('content-type')
    return new Response(null, { status: 304, headers })
  }
  const ims = request.headers.get('if-modified-since')
  if (!inm && ims) {
    const imsMs = new Date(ims).getTime()
    if (!Number.isNaN(imsMs) && imsMs >= lastModifiedMs) {
      headers.delete('content-type')
      return new Response(null, { status: 304, headers })
    }
  }

  // Range
  const range = request.headers.get('range')
  if (range && range.startsWith('bytes=')) {
    const m = range.match(/^bytes=(\d*)-(\d*)$/)
    if (m) {
      let start = m[1] ? Number(m[1]) : NaN
      let end = m[2] ? Number(m[2]) : NaN
      let size = stat.size
      if (Number.isNaN(start) && !Number.isNaN(end)) {
        start = Math.max(0, size - end)
        end = size - 1
      } else if (Number.isNaN(end) || end >= size) {
        end = size - 1
      }
      if (Number.isNaN(start) || start < 0 || start >= size || end < start) {
        headers.set('content-range', `bytes */${size}`)
        return new Response(null, { status: 416, headers })
      }
      const chunk = fs.readFileSync(filePath).subarray(start, end + 1)
      headers.set('content-range', `bytes ${start}-${end}/${size}`)
      headers.set('content-length', String(chunk.length))
      return new Response(new Uint8Array(chunk), { status: 206, headers })
    }
  }
  headers.set('content-length', String(stat.size))
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
  const data = fs.readFileSync(filePath)
  return new Response(new Uint8Array(data), { status: 200, headers })
}

export function safeJoin(base: string, rel: string): string | null {
  const baseAbs = path.resolve(base)
  let decoded = rel
  try { decoded = decodeURIComponent(rel) } catch { /* ignore */ }
  const target = path.resolve(baseAbs, '.' + path.sep + decoded)
  if (target !== baseAbs && !target.toLowerCase().startsWith(baseAbs.toLowerCase() + path.sep)) return null
  return target
}
