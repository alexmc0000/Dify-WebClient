import { type NextRequest, NextResponse } from 'next/server'
import { getDifyServerConfig } from '@/config/server'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const { apiUrl, apiKey, configured, userPrefix } = getDifyServerConfig()

  if (!configured) {
    return NextResponse.json(
      { error: '尚未配置 Dify API Key，请在 Vercel 环境变量中设置 NEXT_PUBLIC_APP_KEY 或 DIFY_API_KEY。' },
      { status: 503 },
    )
  }

  let incoming: FormData
  try {
    incoming = await request.formData()
  }
  catch {
    return NextResponse.json({ error: '请求不是有效的 multipart/form-data。' }, { status: 400 })
  }

  const file = incoming.get('file')
  if (!file || typeof file === 'string')
    return NextResponse.json({ error: '缺少上传文件。' }, { status: 400 })

  const user = String(incoming.get('user') || userPrefix)

  const outgoing = new FormData()
  outgoing.append('file', file as Blob, (file as File).name || 'upload.txt')
  outgoing.append('user', user)

  try {
    const res = await fetch(`${apiUrl}/files/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: outgoing,
      cache: 'no-store',
    })

    const raw = await res.text()
    let data: { id?: string; message?: string } = {}
    try {
      data = JSON.parse(raw)
    }
    catch {
      data = { message: raw.slice(0, 300) }
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: data.message || `Dify 文件上传失败（${res.status}）` },
        { status: res.status },
      )
    }

    if (!data.id) {
      return NextResponse.json(
        { error: 'Dify 文件上传成功但未返回 id，请检查 Dify 版本与文件类型设置。' },
        { status: 502 },
      )
    }

    return NextResponse.json(data)
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json(
      { error: `无法连接 Dify：${message}。若使用 Vercel，请确认 NEXT_PUBLIC_API_URL 是公网可访问地址。` },
      { status: 502 },
    )
  }
}
