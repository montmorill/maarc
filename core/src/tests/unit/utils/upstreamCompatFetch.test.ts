import { describe, it, expect } from 'vitest'
import { adaptUpstreamRequest } from '@maarc/core/utils/http/upstreamCompatFetch'

function jsonInit(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }
}

describe('adaptUpstreamRequest（上游 AARC 请求格式兼容）', () => {
  it('[FromForm] POST：JSON body 转为 FormData', () => {
    const { url, init } = adaptUpstreamRequest(
      'http://localhost/api/auth/login',
      jsonInit({ username: 'u', password: 'p', expireHrs: 3 }),
    )
    expect(url).toBe('http://localhost/api/auth/login')
    expect(init.body).toBeInstanceOf(FormData)
    expect([...(init.body as FormData).entries()]).toEqual([
      ['username', 'u'], ['password', 'p'], ['expireHrs', '3'],
    ])
    expect(new Headers(init.headers).has('content-type')).toBe(false)
  })

  it('[FromForm] 的数组字段按重复字段名提交', () => {
    const { init } = adaptUpstreamRequest(
      'http://localhost/api/userFavorite/setGroups',
      jsonInit({ type: 1, objectId: 2, groups: ['a', 'b'] }),
    )
    expect([...(init.body as FormData).entries()]).toEqual([
      ['type', '1'], ['objectId', '2'], ['groups', 'a'], ['groups', 'b'],
    ])
  })

  it('简单参数 POST：JSON body 搬到 query 并移除 body', () => {
    const { url, init } = adaptUpstreamRequest(
      'http://localhost/api/save/fork',
      jsonInit({ id: 12 }),
    )
    expect(url).toBe('http://localhost/api/save/fork?id=12')
    expect(init.body).toBeUndefined()
  })

  it('updateData：id/enforce 进 query，其余进 FormData', () => {
    const { url, init } = adaptUpstreamRequest(
      'http://localhost/api/save/updateData',
      jsonInit({ id: 5, enforce: true, data: '{}', staCount: 1, lineCount: 2, mustBackup: false }),
    )
    expect(url).toBe('http://localhost/api/save/updateData?id=5&enforce=true')
    expect([...(init.body as FormData).entries()]).toEqual([
      ['data', '{}'], ['staCount', '1'], ['lineCount', '2'], ['mustBackup', 'false'],
    ])
  })

  it('DELETE + [FromForm]：query 参数搬到 FormData body', () => {
    const { url, init } = adaptUpstreamRequest(
      'http://localhost/api/userFavorite/remove?id=7',
      { method: 'DELETE' },
    )
    expect(url).toBe('http://localhost/api/userFavorite/remove')
    expect([...(init.body as FormData).entries()]).toEqual([['id', '7']])
  })

  it('[FromBody] JSON 请求保持原样', () => {
    const body = JSON.stringify({ name: 'x' })
    const { url, init } = adaptUpstreamRequest(
      'http://localhost/api/save/add',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body },
    )
    expect(url).toBe('http://localhost/api/save/add')
    expect(init.body).toBe(body)
    expect(new Headers(init.headers).get('content-type')).toBe('application/json')
  })
})
