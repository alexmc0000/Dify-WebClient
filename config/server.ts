import 'server-only'

const trimSlash = (url: string) => url.replace(/\/+$/, '')

/**
 * 只在 Next.js 服务端 API Route 中使用。
 * 这样 App Key 不会进入浏览器 bundle（浏览器端只拿不到真实 Key）。
 */
export function getDifyServerConfig() {
  const appId = process.env.NEXT_PUBLIC_APP_ID || ''
  const apiUrl = trimSlash(process.env.NEXT_PUBLIC_API_URL || '')
  const publicKey = process.env.NEXT_PUBLIC_APP_KEY || ''
  // 生产环境推荐单独设置 DIFY_API_KEY（不带 NEXT_PUBLIC_ 前缀）
  const apiKey = process.env.DIFY_API_KEY || publicKey

  const configured = Boolean(
    apiUrl
    && apiKey
    && !/YOUR/i.test(apiKey)
    && !apiKey.trim().startsWith('<'),
  )

  return {
    appId,
    apiUrl,
    apiKey,
    configured,
    userPrefix: `tuomin_${appId || 'web'}`,
  }
}

/** Vercel Serverless 无法访问 RFC1918 内网地址 */
export function isPrivateUrl(url: string) {
  return /^https?:\/\/(?:10\.|127\.|localhost(?:[:/]|$)|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(
    url,
  )
}
