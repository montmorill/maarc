import { describe, expect, it } from 'bun:test'
import { app } from '../index'
import { UPSTREAM_AARC_ROUTES, isFrozenUpstreamPath } from '../compat/upstreamRoutes'

/**
 * 锁定上游 AARC HTTP 兼容接口：
 * 冻结清单与 Elysia 实际注册路由必须双向一致。
 * 如需改动 /api、/sudo、/dev、/proxy、/collab/snapshot、静态资源等上游路径，必须先更新
 * server/src/compat/upstreamRoutes.ts 并确认是否破坏上游兼容性；本项目新增接口请使用 /maarc/* 等独立前缀。
 */
describe('上游 AARC 兼容接口冻结', () => {
  const appRoutes = app.routes.map(r => ({
    method: String(r.method).toUpperCase(),
    path: r.path,
  }))

  it('冻结清单中的接口全部已注册且 HTTP 方法一致', () => {
    const missing: string[] = []
    for (const expected of UPSTREAM_AARC_ROUTES) {
      const found = appRoutes.some(actual =>
        actual.path === expected.path && actual.method === expected.method,
      )
      if (!found) missing.push(`${expected.method} ${expected.path}`)
    }
    expect(missing).toEqual([])
  })

  it('冻结路径下不存在清单之外的路由', () => {
    const manifest = new Set(UPSTREAM_AARC_ROUTES.map(r => `${r.method} ${r.path}`))
    const unexpected = appRoutes
      .filter(r => isFrozenUpstreamPath(r.path) && r.method !== 'OPTIONS')
      .map(r => `${r.method} ${r.path}`)
      .filter(key => !manifest.has(key))
    expect(unexpected).toEqual([])
  })

  it('冻结清单不存在重复项', () => {
    const keys = UPSTREAM_AARC_ROUTES.map(r => `${r.method} ${r.path}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
