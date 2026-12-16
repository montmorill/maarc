/**
 * 请求格式兼容层：把 Eden 默认发送的 JSON body 适配成上游 AARC（ASP.NET Core）期望的格式。
 *
 * 上游接口绑定方式：
 * - [FromForm]：multipart/form-data 表单（JSON body 需转 FormData）
 * - 简单类型参数（无 [FromForm]/[FromBody]）：从 query 读取（JSON body 需搬到 URL query）
 * - DELETE + [FromForm]：表单放在 DELETE body 中（当前 apiStore 用 query 传参，需搬回 FormData）
 * - [FromBody] JSON、纯 GET query、文件上传（Eden 自动 FormData）：保持原样
 *
 * 这样同一套前端请求既能连上游主站（C#），也能连当前 MAARC 后端（已兼容 FormData/query/JSON）。
 */

type CompatRule =
  | { kind: 'form' }
  | { kind: 'query' }
  | { kind: 'queryForm'; queryKeys: string[] }
  | { kind: 'formFromQuery' }

const RULES: Record<string, CompatRule> = {
  // AuthController.Login([FromForm])
  'POST /api/auth/login': { kind: 'form' },

  // SudoController（全部 [FromForm]）
  'POST /sudo/initAdmin': { kind: 'form' },
  'POST /sudo/initUsersFromCsv': { kind: 'form' },
  'POST /sudo/runBackupCleanup': { kind: 'form' },
  'POST /sudo/migrateDb': { kind: 'form' },
  'POST /sudo/removeAllPublicSaveEditAuthGrants': { kind: 'form' },
  'POST /sudo/unbindEmail': { kind: 'form' },
  'POST /sudo/getMaxSaveId': { kind: 'form' },
  'POST /sudo/setUserAsAdmin': { kind: 'form' },

  // UserController [FromForm] 接口
  'POST /api/user/add': { kind: 'form' },
  'POST /api/user/changeCredit': { kind: 'form' },
  'POST /api/user/requestBindEmail': { kind: 'form' },
  'POST /api/user/confirmBindEmail': { kind: 'form' },
  'POST /api/user/setPasswordResetQA': { kind: 'form' },
  'POST /api/user/requestPasswordReset': { kind: 'form' },
  'POST /api/user/confirmPasswordReset': { kind: 'form' },

  // SaveController：简单参数走 query；updateData 为 query + form 混合
  'POST /api/save/fork': { kind: 'query' },
  'POST /api/save/restore': { kind: 'query' },
  'POST /api/save/kick': { kind: 'query' },
  'POST /api/save/applyBackup': { kind: 'query' },
  'POST /api/save/updateData': { kind: 'queryForm', queryKeys: ['id', 'enforce'] },

  // SaveFolderController：简单参数走 query
  'POST /api/saveFolder/move': { kind: 'query' },
  'POST /api/saveFolder/addSaveToFolder': { kind: 'query' },
  'POST /api/saveFolder/removeSaveFromFolder': { kind: 'query' },
  'POST /api/saveFolder/moveSaveToFolder': { kind: 'query' },

  // SaveCommentController
  'POST /api/saveComment/add': { kind: 'form' },
  'POST /api/saveComment/setDeprecated': { kind: 'form' },
  'DELETE /api/saveComment/delete': { kind: 'formFromQuery' },

  // UserFileController
  'POST /api/userFile/edit': { kind: 'form' },
  'DELETE /api/userFile/delete': { kind: 'formFromQuery' },

  // UserFavoriteController
  'POST /api/userFavorite/add': { kind: 'form' },
  'DELETE /api/userFavorite/remove': { kind: 'formFromQuery' },
  'POST /api/userFavorite/setGroups': { kind: 'form' },
  'POST /api/userFavorite/renameGroup': { kind: 'form' },
  'DELETE /api/userFavorite/deleteGroup': { kind: 'formFromQuery' },
}

function appendFormValue(form: FormData, key: string, value: any) {
  if (value === undefined) return
  if (Array.isArray(value)) {
    for (const item of value) appendFormValue(form, key, item)
    return
  }
  if (value === null) {
    form.append(key, '')
    return
  }
  if (typeof value === 'object') {
    form.append(key, JSON.stringify(value))
    return
  }
  form.append(key, String(value))
}

function formDataFromObject(obj: Record<string, any>): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(obj)) appendFormValue(form, key, value)
  return form
}

function parseJsonObject(body: any): Record<string, any> | null {
  if (typeof body !== 'string' || !body) return null
  try {
    const parsed = JSON.parse(body)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch { /* ignore */ }
  return null
}

/** 按上游绑定规则改写请求（导出便于单元测试） */
export function adaptUpstreamRequest(input: string | URL | Request, init?: RequestInit): { url: string; init: RequestInit } {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
  const nextInit: RequestInit = { ...(init ?? {}) }
  const method = String(nextInit.method ?? 'GET').toUpperCase()
  const ruleKey = `${method} ${url.pathname}`
  const rule = RULES[ruleKey]
  if (!rule) return { url: url.toString(), init: nextInit }

  const headers = new Headers(nextInit.headers)
  const bodyObj = parseJsonObject(nextInit.body)

  if (rule.kind === 'formFromQuery') {
    const form = new FormData()
    for (const [key, value] of url.searchParams) form.append(key, value)
    url.search = ''
    nextInit.body = form
    headers.delete('content-type')
    headers.delete('content-length')
  } else if (bodyObj) {
    if (rule.kind === 'form') {
      nextInit.body = formDataFromObject(bodyObj)
    } else if (rule.kind === 'query') {
      for (const [key, value] of Object.entries(bodyObj)) {
        if (value === undefined || value === null) continue
        if (Array.isArray(value)) {
          for (const item of value) url.searchParams.append(key, String(item))
        } else {
          url.searchParams.append(key, String(value))
        }
      }
      nextInit.body = undefined
    } else if (rule.kind === 'queryForm') {
      const formObj: Record<string, any> = {}
      for (const [key, value] of Object.entries(bodyObj)) {
        if (rule.queryKeys.includes(key)) {
          if (value === undefined || value === null) continue
          if (Array.isArray(value)) {
            for (const item of value) url.searchParams.append(key, String(item))
          } else {
            url.searchParams.append(key, String(value))
          }
        } else {
          formObj[key] = value
        }
      }
      nextInit.body = formDataFromObject(formObj)
    }
    headers.delete('content-type')
    headers.delete('content-length')
  }
  nextInit.headers = headers
  return { url: url.toString(), init: nextInit }
}

/** 传给 Eden Treaty 的 fetcher */
export const upstreamCompatFetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const adapted = adaptUpstreamRequest(input, init)
  return globalThis.fetch(adapted.url, adapted.init)
}) as unknown as typeof fetch
