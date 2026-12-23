import { maintainCustomerSession } from '@/lib/app-auth'

async function status(activity: boolean) {
  try {
    return Response.json(await maintainCustomerSession(activity), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch {
    return Response.json(
      { error: 'Session service temporarily unavailable' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}

export async function GET() {
  return status(false)
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Invalid request origin' }, { status: 403 })
  }
  return status(true)
}
