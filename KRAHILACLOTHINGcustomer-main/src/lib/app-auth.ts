import 'server-only'

import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

const SESSION_COOKIE = 'app-session'

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xxdulxtarlppmeinglen.supabase.co'
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_oV-YbsbLLtfE1GOBAJq4Vg_gkWZSlRv'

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
    return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as SessionPayload
  } catch {
    return null
  }
}

async function writeSession(session: SessionPayload, maxAge = 7200) {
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
  if (error || !data.user?.email) return null
  return { supabase, user: data.user }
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
    await supabase
      .from('customers')
      .upsert(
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
      (data.user.user_metadata?.full_name as string | undefined) ||
      email.split('@')[0]
    const avatarUrl =
      (data.user.user_metadata?.avatar_url as string | undefined) || null

    await writeSession(
      {
        accessToken: data.session.access_token,
        id: data.user.id,
        email: data.user.email || email,
        fullName,
        avatarUrl,
      },
      data.session.expires_in || 7200,
    )

    return {
      id: data.user.id,
      email: data.user.email || email,
      fullName,
      avatar: avatarUrl ? { url: avatarUrl } : null,
    }
  },

  async currentUser(): Promise<AppUser | null> {
    const session = await readSession()
    if (!session) return null

    if (session.accessToken) {
      const supabase = getSupabase()
      const { data } = await supabase.auth.getUser(session.accessToken)
      if (data.user) {
        const fullName =
          (data.user.user_metadata?.full_name as string | undefined) ||
          session.fullName
        const avatarUrl =
          (data.user.user_metadata?.avatar_url as string | undefined) ??
          session.avatarUrl ??
          null
        return {
          id: data.user.id,
          email: data.user.email || session.email,
          fullName,
          avatar: avatarUrl ? { url: avatarUrl } : null,
        }
      }
    }

    return {
      id: session.id,
      email: session.email,
      fullName: session.fullName,
      avatar: session.avatarUrl ? { url: session.avatarUrl } : null,
    }
  },

  async logout() {
    ;(await cookies()).delete(SESSION_COOKIE)
  },

  async updateProfile({ fullName }: { fullName: string }) {
    const session = await readSession()
    if (!session) throw new Error('AUTH_REQUIRED')

    const supabase = getSupabase()
    if (session.accessToken) {
      await supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: '',
      })
      await supabase.auth.updateUser({ data: { full_name: fullName } })
    }

    await supabase
      .from('customers')
      .update({ name: fullName })
      .eq('email', session.email)

    await writeSession({ ...session, fullName })
  },

  async updateProfileImage(file: ProfileImageFile) {
    const session = await readSession()
    if (!session) throw new Error('AUTH_REQUIRED')

    const dataUrl = `data:${file.mimetype};base64,${file.data.toString('base64')}`
    const supabase = getSupabase()
    if (session.accessToken) {
      await supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: '',
      })
      await supabase.auth.updateUser({ data: { avatar_url: dataUrl } })
    }

    await writeSession({ ...session, avatarUrl: dataUrl })
    return { url: dataUrl }
  },
}
