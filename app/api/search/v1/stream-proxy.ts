import { NextRequest } from 'next/server'

/**
 * 将 POST 请求透传到后端同名路径（去掉 /api 前缀），流式响应不做缓冲。
 * Next 的 rewrites 会缓冲 SSE，因此需要流式输出的接口通过 Route Handler 转发。
 */
export async function proxyPostStream(request: NextRequest) {
  const backendBase =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8000'

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  const auth = request.headers.get('authorization')
  if (auth) {
    headers['Authorization'] = auth
  }

  const backendPath = request.nextUrl.pathname.replace(/^\/api/, '')
  // 客户端断开时同时取消后端请求
  const backendRes = await fetch(`${backendBase}${backendPath}${request.nextUrl.search}`, {
    method: 'POST',
    headers,
    body: await request.text(),
    signal: request.signal,
  })

  const contentType = backendRes.headers.get('content-type') || 'application/json'
  if (!backendRes.ok || !contentType.includes('text/event-stream')) {
    return new Response(backendRes.body, {
      status: backendRes.status,
      headers: { 'Content-Type': contentType },
    })
  }

  return new Response(backendRes.body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
