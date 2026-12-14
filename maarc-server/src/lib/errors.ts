export class HttpError extends Error {
  status: number
  constructor(message: string | null | undefined, status = 403) {
    super(message ?? '未知错误')
    this.status = status
  }
}

/** 对应 C# RequestInvalidException：默认 403，响应体为纯文本消息 */
export class RqEx extends HttpError {
  constructor(message?: string | null, status = 403) {
    super(message, status)
  }
}

/** 对应 MAARC.Collab.CollabException */
export class CollabException extends HttpError {
  constructor(message?: string | null, status = 403) {
    super(message ?? '未知错误', status)
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = '') {
    super(message, 401)
  }
}

export function isHttpError(e: unknown): e is HttpError {
  return e instanceof HttpError
}
