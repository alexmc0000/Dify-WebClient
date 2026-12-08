'use client'

/* eslint-disable multiline-ternary */

import { type ReactNode, useEffect, useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Status = {
  configured: boolean
  appId: string
  apiUrl: string
  privateApiUrl: boolean
}

type Outputs = {
  result?: string
  table?: string
  total?: number | string
  masked?: number | string
  kept?: number | string
  redacted?: unknown
}

type RunResult = {
  outputs: Outputs
  run_id?: string
  elapsed_time?: number
}

type UploadReply = { id?: string; error?: string; message?: string }

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({})) as { error?: string; message?: string }
  if (!res.ok)
    throw new Error(data.error || data.message || `请求失败（${res.status}）`)

  return data as T
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700 mb-1.5">{children}</label>
}

function Notice({ tone, title, children }: { tone: 'warn' | 'error'; title: string; children: ReactNode }) {
  const color = tone === 'error'
    ? 'bg-red-50 border-red-200 text-red-800'
    : 'bg-amber-50 border-amber-200 text-amber-900'
  return (
    <div className={`border rounded-xl px-4 py-3 text-sm ${color}`} role="alert">
      <strong className="block mb-1">{title}</strong>
      <div className="leading-6">{children}</div>
    </div>
  )
}

export default function TuominPage() {
  const [status, setStatus] = useState<Status | null>(null)
  const [mode, setMode] = useState<'file' | 'text'>('file')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [keep, setKeep] = useState('')
  const [add, setAdd] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<RunResult | null>(null)
  const [tab, setTab] = useState<'result' | 'table' | 'json'>('result')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/tuomin/status', { cache: 'no-store' })
      .then(res => res.json())
      .then((data: Status) => {
        if (alive)
          setStatus(data)
      })
      .catch(() => {
        if (alive)
          setStatus(null)
      })
    return () => {
      alive = false
    }
  }, [])

  const selectedFile = useMemo<File | null>(() => {
    if (mode === 'file')
      return file

    if (!text.trim() || typeof File === 'undefined')
      return null

    return new File([text], '粘贴文本.txt', { type: 'text/plain;charset=utf-8' })
  }, [mode, file, text])

  const outputs = result?.outputs

  const submit = async () => {
    if (!selectedFile) {
      setError(mode === 'file' ? '请先选择待脱敏文件。' : '请先粘贴待脱敏文本。')
      return
    }

    setBusy(true)
    setError('')
    setResult(null)
    setCopied(false)

    try {
      const form = new FormData()
      form.append('file', selectedFile)

      const uploadRes = await fetch('/api/tuomin/upload', { method: 'POST', body: form })
      const upload = await uploadRes.json().catch(() => ({})) as UploadReply
      if (!uploadRes.ok)
        throw new Error(upload.error || upload.message || `上传失败（${uploadRes.status}）`)

      if (!upload.id)
        throw new Error('上传成功但 Dify 未返回文件 id。')

      const run = await postJson<RunResult>('/api/tuomin/run', {
        upload_file_id: upload.id,
        keep,
        add,
      })
      setResult(run)
    }
    catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
    finally {
      setBusy(false)
    }
  }

  const copyResult = async () => {
    const value = outputs?.result || ''
    if (!value)
      return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
    catch {
      setError('复制失败，请手动选中文本复制。')
    }
  }

  const downloadResult = () => {
    const value = outputs?.result || ''
    if (!value)
      return
    const blob = new Blob([value], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = '脱敏结果.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const stats = [
    { label: '命中词条', value: outputs?.total ?? '—' },
    { label: '实际脱敏', value: outputs?.masked ?? '—' },
    { label: '保留词', value: outputs?.kept ?? '—' },
  ]

  return (
    <main className="min-h-full overflow-y-auto bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">文档脱敏工作台</h1>
            <p className="mt-1 text-sm text-slate-500">
              基于 Dify「tuomin_agent」工作流 · 自定义前端 · 可部署到 Vercel
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${status?.configured ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
            {status?.configured ? 'Dify 已连接' : status ? '未配置 Key' : '检测中…'}
          </span>
        </header>

        <div className="space-y-3">
          {status && !status.configured && (
            <Notice tone="error" title="尚未配置 API Key">
              请在 Vercel 项目环境变量中设置 <code>NEXT_PUBLIC_APP_KEY</code>（推荐同时设置服务端专用的
              <code>DIFY_API_KEY</code>），然后重新部署。本地开发可复制到 <code>.env.local</code>。
            </Notice>
          )}
          {status?.privateApiUrl && (
            <Notice tone="warn" title="当前 API 地址是内网地址，Vercel 无法访问">
              检测到 <code>{status.apiUrl}</code>。Vercel Serverless 运行在公网，不能直接访问 10.x / 192.168.x
              等内网地址。请改用公网 HTTPS 域名、反向代理或内网穿透地址，例如
              <code>https://dify.example.com/v1</code>。若只在公司局域网使用，建议改为本地部署本前端。
            </Notice>
          )}
          {error && (
            <Notice tone="error" title="处理失败">
              {error}
            </Notice>
          )}
        </div>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex gap-2">
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === 'file' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              上传文件
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === 'text' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              粘贴文本
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <FieldLabel>{mode === 'file' ? '待脱敏文件' : '待脱敏文本'}</FieldLabel>
              {mode === 'file' ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                  <input
                    type="file"
                    accept=".pdf,.docx,.doc,.txt,.md"
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-white"
                    onChange={event => setFile(event.target.files?.[0] || null)}
                  />
                  <p className="mt-2 text-xs text-slate-500">
                    {file ? `已选择：${file.name} · ${(file.size / 1024).toFixed(1)} KB` : '支持 PDF / DOCX / TXT / MD'}
                  </p>
                </div>
              ) : (
                <textarea
                  rows={9}
                  value={text}
                  onChange={event => setText(event.target.value)}
                  placeholder="把需要脱敏的正文粘贴到这里…"
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-slate-500"
                />
              )}
            </div>

            <div className="space-y-4">
              <div>
                <FieldLabel>保留词（不会被脱敏）</FieldLabel>
                <input
                  value={keep}
                  onChange={event => setKeep(event.target.value)}
                  placeholder="例如：EXC-2000，励磁调节器"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
                />
              </div>
              <div>
                <FieldLabel>补充脱敏词（LLM 漏检时手动指定）</FieldLabel>
                <input
                  value={add}
                  onChange={event => setAdd(event.target.value)}
                  placeholder="例如：王世豪，13812345678"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
                />
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-xs leading-6 text-slate-500">
                多个词用中英文逗号、分号或换行分隔。文件会上传到你的 Dify 服务，由工作流完成识别与脱敏。
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {busy ? '正在处理…' : '开始脱敏'}
            </button>
            {result?.elapsed_time !== undefined && (
              <span className="text-xs text-slate-500">耗时 {result.elapsed_time}s</span>
            )}
          </div>
        </section>

        {result && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 grid grid-cols-3 gap-3">
              {stats.map(item => (
                <div key={item.label} className="rounded-xl bg-slate-50 p-4 text-center">
                  <div className="text-2xl font-semibold text-slate-900">{item.value}</div>
                  <div className="mt-1 text-xs text-slate-500">{item.label}</div>
                </div>
              ))}
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {([
                  ['result', '脱敏全文'],
                  ['table', '对照表'],
                  ['json', '原始输出'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`rounded-lg px-3 py-1.5 text-sm ${tab === key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={copyResult}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
                >
                  {copied ? '已复制' : '复制全文'}
                </button>
                <button
                  type="button"
                  onClick={downloadResult}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700"
                >
                  下载 TXT
                </button>
              </div>
            </div>

            <div className="max-h-[520px] overflow-auto rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              {tab === 'result' && (
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-slate-800">
                  {outputs?.result || '工作流未返回脱敏全文。'}
                </pre>
              )}
              {tab === 'table' && (
                <div className="prose prose-sm max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {outputs?.table || '工作流未返回对照表。'}
                  </ReactMarkdown>
                </div>
              )}
              {tab === 'json' && (
                <pre className="whitespace-pre-wrap break-all text-xs leading-6 text-slate-700">
                  {JSON.stringify(outputs ?? {}, null, 2)}
                </pre>
              )}
            </div>

            {result.run_id && (
              <p className="mt-3 text-xs text-slate-400">运行 ID：{result.run_id}</p>
            )}
          </section>
        )}

        <footer className="mt-8 text-center text-xs text-slate-400">
          Forked from weimoyo/Dify-WebClient · 脱敏工作流前端定制版
        </footer>
      </div>
    </main>
  )
}
