import { NextResponse } from 'next/server'

export async function GET() {
  // Same answer for every visitor and only changes with a redeploy, so the CDN
  // can serve it without invoking the function.
  return NextResponse.json(
    {
      provider: process.env.WHATSAPP_PROVIDER || 'meta',
      mockMode: process.env.WHATSAPP_PROVIDER === 'mock',
    },
    { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=3600' } }
  )
}
