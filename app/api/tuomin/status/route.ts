import { NextResponse } from 'next/server'
import { getDifyServerConfig, isPrivateUrl } from '@/config/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET() {
  const { appId, apiUrl, configured } = getDifyServerConfig()
  return NextResponse.json({
    configured,
    appId,
    apiUrl,
    privateApiUrl: isPrivateUrl(apiUrl),
  })
}
