'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState } from 'react'
import {
  createAccountAction,
  loginAction,
  logoutAction,
  type AuthActionState,
  updateProfileAction,
  updateProfileImageAction,
} from './actions'

type AccountUser = {
  avatarUrl: string | null
  email: string
  fullName: string
}

const initialState: AuthActionState = {}

export default function AccountClient({ user }: { user: AccountUser | null }) {
  const router = useRouter()
  const [mode, setMode] = useState<'login' | 'register'>('register')
  const [signupState, signupAction, signupPending] = useActionState(createAccountAction, initialState)
  const [loginState, loginFormAction, loginPending] = useActionState(loginAction, initialState)
  const [profileState, profileAction, profilePending] = useActionState(updateProfileAction, initialState)
  const [imageState, imageAction, imagePending] = useActionState(updateProfileImageAction, initialState)
  const state = mode === 'register' ? signupState : loginState

  useEffect(() => {
    if (state.success) router.replace('/')
  }, [router, state.success])

  useEffect(() => {
    if (profileState.success) router.refresh()
  }, [profileState.success, router])

  useEffect(() => {
    if (imageState.success) router.refresh()
  }, [imageState.success, router])

  if (user) {
    const initials = user.fullName
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()

    return (
      <main className="account-session">
        <section className="account-heading">
          <div>
            <span className="eyebrow">My Krahila</span>
            <h1>Welcome, {user.fullName}.</h1>
            <p>Your account is ready for saved pieces, order updates, and private offers.</p>
          </div>
          <div className="member-status">
            <span className="relative overflow-hidden">
              {user.avatarUrl ? (
                <Image src={user.avatarUrl} alt={`${user.fullName} profile picture`} fill sizes="42px" className="object-cover" />
              ) : initials}
            </span>
            <div>
              <small>Krahila member</small>
              <b>{user.email}</b>
            </div>
          </div>
        </section>
        <section className="section bg-[#f7f8f6]">
          <div className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <article className="rounded-2xl bg-[#123f2d] p-7 text-white shadow-[0_20px_60px_rgba(18,63,45,0.14)] sm:p-9">
              <span className="eyebrow !text-[#bcd8ca]">Customer profile</span>
              <div className="relative my-7 grid h-20 w-20 overflow-hidden rounded-full border border-white/25 bg-white/10 text-xl font-bold">
                {user.avatarUrl ? (
                  <Image src={user.avatarUrl} alt={`${user.fullName} profile picture`} fill sizes="80px" className="object-cover" />
                ) : (
                  <span className="grid h-full w-full place-items-center">{initials}</span>
                )}
              </div>
              <h2 className="text-2xl font-semibold">{user.fullName}</h2>
              <p className="mt-2 break-all text-sm text-white/70">{user.email}</p>
              <dl className="mt-8 grid gap-4 border-t border-white/15 pt-6 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-white/60">Membership</dt>
                  <dd className="font-semibold">Krahila member</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-white/60">Sign-in method</dt>
                  <dd className="font-semibold">Email &amp; password</dd>
                </div>
              </dl>
            </article>

            <article className="rounded-2xl border border-[#dfe4e1] bg-white p-7 sm:p-9">
              <span className="eyebrow">Profile details</span>
              <h2 className="mt-2 text-2xl font-semibold text-[#17211c]">Keep your details current.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#68716c]">
                Update the name used across your Krahila customer account. Your email address is the secure sign-in for this membership.
              </p>

              <form action={imageAction} className="mt-8 rounded-xl border border-[#dfe4e1] bg-[#f7f8f6] p-4">
                <label className="grid gap-2 text-xs font-semibold text-[#4d5752]">
                  Profile picture
                  <input
                    className="block w-full cursor-pointer rounded-md border border-[#c6cec9] bg-white text-xs text-[#68716c] file:mr-3 file:border-0 file:border-r file:border-[#dfe4e1] file:bg-[#edf3ef] file:px-4 file:py-3 file:text-xs file:font-semibold file:text-[#176b4a]"
                    name="profileImage"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                  />
                </label>
                <p className="mt-2 text-[11px] leading-5 text-[#7b847f]">JPG, PNG, or WebP. Maximum size 5 MB.</p>
                {imageState.error && <p className="auth-error mt-3!" role="alert">{imageState.error}</p>}
                {imageState.success && (
                  <p className="mt-3 rounded-md bg-[#e6f2eb] px-3 py-3 text-xs font-semibold text-[#176b4a]" role="status">
                    Your profile picture has been updated.
                  </p>
                )}
                <button className="button primary mt-4" type="submit" disabled={imagePending}>
                  {imagePending ? 'Uploading…' : user.avatarUrl ? 'Change picture' : 'Upload picture'}
                </button>
              </form>

              <form action={profileAction} className="mt-8 grid gap-5">
                <label className="grid gap-2 text-xs font-semibold text-[#4d5752]">
                  Full name
                  <input
                    className="h-12 rounded-md border border-[#c6cec9] px-3 text-sm font-normal text-[#17211c] outline-none transition focus:border-[#176b4a] focus:ring-3 focus:ring-[#176b4a]/10"
                    defaultValue={user.fullName}
                    maxLength={100}
                    name="fullName"
                    autoComplete="name"
                    required
                  />
                </label>
                <label className="grid gap-2 text-xs font-semibold text-[#4d5752]">
                  Email address
                  <input
                    className="h-12 cursor-not-allowed rounded-md border border-[#dfe4e1] bg-[#f4f6f5] px-3 text-sm font-normal text-[#68716c]"
                    value={user.email}
                    readOnly
                    aria-describedby="profile-email-note"
                  />
                </label>
                <p id="profile-email-note" className="-mt-2 text-xs leading-5 text-[#7b847f]">
                  Your sign-in email cannot be changed from this profile.
                </p>
                {profileState.error && <p className="auth-error" role="alert">{profileState.error}</p>}
                {profileState.success && (
                  <p className="rounded-md bg-[#e6f2eb] px-3 py-3 text-xs font-semibold text-[#176b4a]" role="status">
                    Your profile has been updated.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-3">
                  <button className="button primary" type="submit" disabled={profilePending}>
                    {profilePending ? 'Saving…' : 'Save profile'}
                  </button>
                  <Link className="button secondary" href="/">Continue shopping</Link>
                </div>
              </form>

              <form action={logoutAction} className="mt-8 border-t border-[#e3e7e4] pt-6">
                <button className="text-link text-[#a8322a]" type="submit">Sign out of Krahila</button>
              </form>
            </article>
          </div>
        </section>
      </main>
    )
  }

  const pending = mode === 'register' ? signupPending : loginPending

  return (
    <main className="account">
      <div className="account-image">
        <Image src="/assets/f5456.png" alt="Krahila studio brand story" fill priority sizes="(max-width: 780px) 100vw, 50vw" />
        <div>
          <span className="pill light">Krahila membership</span>
          <h2>Your wardrobe,<br />considered.</h2>
          <p>Save favorites, follow orders, and receive private access to new edits.</p>
        </div>
      </div>
      <div className="account-form">
        <Link className="brand" href="/">KRAHILA / CLOTHING LINE</Link>
        <span className="eyebrow">{mode === 'register' ? 'Join Krahila' : 'Welcome back'}</span>
        <h1>{mode === 'register' ? 'Create your account' : 'Sign in to your account'}</h1>
        <p>{mode === 'register' ? 'Create an account with your email and password.' : 'Continue to your saved pieces and order history.'}</p>
        <form action={mode === 'register' ? signupAction : loginFormAction}>
          {mode === 'register' && (
            <label>Full name<input name="fullName" autoComplete="name" required /></label>
          )}
          <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
          <label>Password<input name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={8} required /></label>
          {mode === 'register' && (
            <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
          )}
          {state.error && <p className="auth-error" role="alert">{state.error}</p>}
          <button className="button primary" disabled={pending}>
            {pending ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <button className="text-link" onClick={() => setMode(mode === 'register' ? 'login' : 'register')}>
          {mode === 'register' ? 'Already have an account? Sign in' : 'New to Krahila? Create an account'}
        </button>
        <p className="auth-privacy">.</p>
      </div>
    </main>
  )
}
