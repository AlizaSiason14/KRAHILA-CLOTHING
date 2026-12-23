import 'server-only'

import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

const SESSION_COOKIE = 'app-session'
const IDLE_LIMIT_MS = 3 * 60 * 60 * 1000

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xxdulxtarlppmeinglen.supabase.co'
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_oV-YbsbLLtfE1GOBAJq4Vg_gkWZSlRv'

function getSupabase() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

type Credentials = { email: string; password: string }
type SignupDetails = Credentials & { fullName: string }
type ProfileImageFile = {
  data: Buffer
  mimetype: string
  size: number
}

export type AppUser = {
  id: string
  email: string
  fullName: string
  avatar: { url: string } | null
}

type SessionPayload = {
  refreshToken?: string
  expiresAt?: number
  lastActivity?: number
  accessToken?: string
  id: string
  email: string
  fullName: string
  avatarUrl?: string | null
}

async function readSession(): Promise<SessionPayload | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value
  if (!raw) return null
  try {
    const session = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as SessionPayload
    if (
      !session.accessToken ||
      !Number.isFinite(session.lastActivity) ||
      Date.now() - session.lastActivity! >= IDLE_LIMIT_MS ||
      session.lastActivity! > Date.now() + 60000
    )
      return null
    return session
  } catch {
    return null
  }
}

async function writeSession(session: SessionPayload) {
  session = { ...session, lastActivity: session.lastActivity ?? Date.now() }
  const maxAge = Math.max(0, Math.ceil((session.lastActivity! + IDLE_LIMIT_MS - Date.now()) / 1000))
  const encoded = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url')
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, encoded, {
    httpOnly: true,
    maxAge,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
}

export async function getOrderSession() {
  const session = await readSession()
  if (!session?.accessToken) return null
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${session.accessToken}` } },
  })
  const { data, error } = await supabase.auth.getUser(session.accessToken)
  if (
    error ||
    !data.user?.email ||
    data.user.id !== session.id ||
    data.user.email.toLowerCase() !== session.email.toLowerCase()
  )
    return null
  return { supabase, user: data.user }
}

export async function maintainCustomerSession(activity: boolean) {
  let session = await readSession()
  if (!session) {
    ;(await cookies()).delete(SESSION_COOKIE)
    return { authenticated: false }
  }
  const supabase = getSupabase()
  let refreshed = false
  if (
    session.refreshToken &&
    (!session.expiresAt || session.expiresAt * 1000 <= Date.now() + 5 * 60 * 1000)
  ) {
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: session.refreshToken,
    })
    if (error || !data.session) {
      if (error && (!error.status || error.status >= 500)) throw error
      ;(await cookies()).delete(SESSION_COOKIE)
      return { authenticated: false }
    }
    session = {
      ...session,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
    }
    refreshed = true
  }
  const { data, error } = await supabase.auth.getUser(session.accessToken)
  if (error || !data.user) {
    if (error && (!error.status || error.status >= 500)) throw error
    ;(await cookies()).delete(SESSION_COOKIE)
    return { authenticated: false }
  }
  if (activity) session.lastActivity = Date.now()
  if (activity || refreshed) await writeSession(session)
  return { authenticated: true, idleExpiresAt: session.lastActivity! + IDLE_LIMIT_MS, refreshed }
}

export const appAuth = {
  async createAccount({ email, fullName, password }: SignupDetails): Promise<AppUser> {
    const supabase = getSupabase()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    })

    if (error || !data.user) {
      throw new Error(error?.message || 'Unable to create account.')
    }

    // Sync customer record into public.customers for the Admin portal
    await supabase.from('customers').upsert(
      {
        id: `cust-${data.user.id}`,
        name: fullName,
        email,
        tier: 'Bronze',
        total_spend: 0,
        member_since: new Date().toISOString().slice(0, 10),
      },
      { onConflict: 'id' },
    )

    await writeSession({
      accessToken: data.session?.access_token,
      refreshToken: data.session?.refresh_token,
      expiresAt: data.session?.expires_at,
      id: data.user.id,
      email: data.user.email || email,
      fullName,
      avatarUrl: null,
    })

    return {
      id: data.user.id,
      email: data.user.email || email,
      fullName,
      avatar: null,
    }
  },

  async login({ email, password }: Credentials): Promise<AppUser> {
    const supabase = getSupabase()
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error || !data.user || !data.session) {
      throw new Error(error?.message || 'Invalid email or password.')
    }

    const fullName =
      (data.user.user_metadata?.full_name as string | undefined) || email.split('@')[0]
    const avatarUrl = (data.user.user_metadata?.avatar_url as string | undefined) || null

    await writeSession({
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      id: data.user.id,
      email: data.user.email || email,
      fullName,
      avatarUrl,
    })

    return {
      id: data.user.id,
      email: data.user.email || email,
      fullName,
      avatar: avatarUrl ? { url: avatarUrl } : null,
    }
  },

  async currentUser(): Promise<AppUser | null> {
    const authenticated = await getOrderSession()
    if (!authenticated) return null
    const user = authenticated.user
    const avatarUrl = user.user_metadata?.avatar_url || null
    return {
      id: user.id,
      email: user.email!,
      fullName: user.user_metadata?.full_name || user.email!.split('@')[0],
      avatar: avatarUrl ? { url: avatarUrl } : null,
    }
  },

  async logout() {
    ;(await cookies()).delete(SESSION_COOKIE)
  },

  async updateProfile({ fullName }: { fullName: string }) {
    const session = await readSession()
    if (!session || !(await getOrderSession())) throw new Error('AUTH_REQUIRED')

    const supabase = getSupabase()
    if (session.accessToken) {
      await supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken || '',
      })
      await supabase.auth.updateUser({ data: { full_name: fullName } })
    }

    await supabase.from('customers').update({ name: fullName }).eq('email', session.email)

    await writeSession({ ...session, fullName, lastActivity: Date.now() })
  },

  async updateProfileImage(file: ProfileImageFile) {
    const session = await readSession()
    if (!session || !(await getOrderSession())) throw new Error('AUTH_REQUIRED')

    const dataUrl = `data:${file.mimetype};base64,${file.data.toString('base64')}`
    const supabase = getSupabase()
    if (session.accessToken) {
      await supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken || '',
      })
      await supabase.auth.updateUser({ data: { avatar_url: dataUrl } })
    }

    await writeSession({ ...session, avatarUrl: dataUrl, lastActivity: Date.now() })
    return { url: dataUrl }
  },
}
