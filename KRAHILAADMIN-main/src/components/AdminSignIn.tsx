import { FormEvent, ReactNode, useEffect, useState } from "react"
import { supabase } from "../lib/supabase"

export function AdminSignIn({ children }: { children: ReactNode }) {
  const [allowed, setAllowed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let mounted = true
    async function check() {
      const { data } = await supabase.auth.getUser()
      if (mounted) {
        setAllowed(data.user?.app_metadata?.role === "admin")
        setLoading(false)
      }
    }
    void check()
    const { data } = supabase.auth.onAuthStateChange(() => {
      setTimeout(check, 0)
    })
    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError("")
    const form = new FormData(event.currentTarget)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      })
      if (error) throw error
      if (data.user?.app_metadata?.role !== "admin")
        throw new Error(
          "This account needs the Supabase admin role to manage products.",
        )
      setAllowed(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign in")
    } finally {
      setBusy(false)
    }
  }
  if (loading) return <p role="status">Checking admin session…</p>
  if (allowed)
    return (
      <>
        <button
          className="secondary"
          onClick={() => void supabase.auth.signOut()}
        >
          Sign out
        </button>
        {children}
      </>
    )
  return (
    <main className="mx-auto mt-20 max-w-md rounded-xl border p-8">
      <h1 className="text-2xl font-semibold">Krahila admin</h1>
      <form onSubmit={signIn} className="mt-6 grid gap-4">
        <label>
          Email
          <input
            className="input"
            name="email"
            type="email"
            autoComplete="username"
            required
          />
        </label>
        <label>
          Password
          <input
            className="input"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  )
}
