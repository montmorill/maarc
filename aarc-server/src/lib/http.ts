export function jsonText(value: string | null | undefined): Response {
  return new Response(JSON.stringify(value ?? null), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}
