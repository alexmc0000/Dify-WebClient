import { type NextRequest, NextResponse } from 'next/server'
import { getDifyServerConfig } from '@/config/server'

export const runtime = 'nodejs'
export const maxDuration = 60

type RunBody = {
  upload_file_id?: string
  keep?: string
  add?: string
  user?: string
}

type DifyWorkflowResponse = {
  task_id?: string
  workflow_run_id?: string
  data?: {
    id?: string
    status?: string
    outputs?: Record<string, unknown>
    error?: string | null
    elapsed_time?: number
  }
  message?: string
}

export async function POST(request: NextRequest) {
  const { apiUrl, apiKey, configured, userPrefix } = getDifyServerConfig()

  if (!configured) {
    return NextResponse.json(
      { error: '尚未配置 Dify API Key，请在 Vercel 环境变量中设置 NEXT_PUBLIC_APP_KEY 或 DIFY_API_KEY。' },
      { status: 503 },
    )
  }

  let body: RunBody
  try {
    body = await request.json()
  }
  catch {
    return NextResponse.json({ error: '请求体必须是 JSON。' }, { status: 400 })
  }

  if (!body.upload_file_id)
    return NextResponse.json({ error: '缺少 upload_file_id，请先上传文件。' }, { status: 400 })

  const payload = {
    inputs: {
      file: {
        transfer_method: 'local_file',
        upload_file_id: body.upload_file_id,
      },
      keep: body.keep || '',
      add: body.add || '',
    },
    response_mode: 'blocking',
    user: body.user || userPrefix,
  }

  try {
    const res = await fetch(`${apiUrl}/workflows/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    })

    const data = await res.json().catch(() => ({})) as DifyWorkflowResponse

    if (!res.ok) {
      return NextResponse.json(
        { error: data.message || `Dify 工作流调用失败（${res.status}）` },
        { status: res.status },
      )
    }

    const run = data.data
    if (run?.status && !['succeeded', 'completed'].includes(run.status)) {
      return NextResponse.json(
        { error: run.error || `工作流执行状态异常：${run.status}` },
        { status: 502 },
      )
    }

    return NextResponse.json({
      outputs: run?.outputs || {},
      run_id: run?.id || data.workflow_run_id || data.task_id,
      elapsed_time: run?.elapsed_time,
    })
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json(
      { error: `无法连接 Dify：${message}。若使用 Vercel，请确认 NEXT_PUBLIC_API_URL 是公网可访问地址。` },
      { status: 502 },
    )
  }
}
