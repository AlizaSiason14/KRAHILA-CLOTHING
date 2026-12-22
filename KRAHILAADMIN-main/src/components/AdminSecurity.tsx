import { type FormEvent, useEffect, useState } from "react"
import { supabase } from "../lib/supabase"
import { Card, Field } from "./ui"

function AccessScreen({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#f5f5f4] p-5">
      <section className="w-full max-w-md rounded-2xl border border-[#e2e2df] bg-white p-7 shadow-lg">
        <h1 className="mb-5 text-xl font-bold">{title}</h1>
        {children}
      </section>
    </main>
  )
}

export function AdminMfaChallenge({
  factorId,
  onVerified,
  onCancel,
}: {
  factorId: string
  onVerified: () => Promise<void>
  onCancel: () => Promise<void>
}) {
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const result = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code,
      })
      if (result.error) throw result.error
      await onVerified()
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to verify the code.",
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <AccessScreen title="Verify your admin sign-in">
      <p className="mb-4">
        Enter the six-digit code from your authenticator app.
      </p>
      <form onSubmit={submit}>
        <Field label="Authenticator code">
          <input
            autoFocus
            className="input"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        {error && (
          <p role="alert" className="mb-3 text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button className="primary" disabled={busy}>
            Verify and sign in
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={async () => {
              try {
                await onCancel()
              } catch {
                setError("Unable to sign out. Try again.")
              }
            }}
          >
            Cancel sign-in
          </button>
        </div>
      </form>
    </AccessScreen>
  )
}

export function AdminPasswordReset({
  onDone,
  onCancel,
}: {
  onDone: () => Promise<void>
  onCancel: () => Promise<void>
}) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (password !== confirm) {
      setError("Passwords must match.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const result = await supabase.auth.updateUser({ password })
      if (result.error || !result.data.user)
        throw new Error(
          result.error?.message || "Unable to confirm the password change.",
        )
      await onDone()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update the password.",
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <AccessScreen title="Set a new password">
      <form onSubmit={submit}>
        <Field label="New password">
          <input
            className="input"
            autoComplete="new-password"
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label="Confirm password">
          <input
            className="input"
            autoComplete="new-password"
            type="password"
            minLength={8}
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
        {error && (
          <p role="alert" className="mb-3 text-red-700">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save password and return to sign-in"}
        </button>
        <button
          className="secondary mt-3"
          type="button"
          disabled={busy}
          onClick={() => {
            void onCancel().catch(() =>
              setError("Unable to sign out. Try again."),
            )
          }}
        >
          Return to sign-in
        </button>
      </form>
    </AccessScreen>
  )
}

export function AdminSecurity() {
  const [factors, setFactors] = useState<{
    id: string
    friendly_name?: string
    status: string
  }[]>([])
  const [enrollment, setEnrollment] = useState<{
    id: string
    qr_code: string
    secret: string
  } | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  async function refresh() {
    const result = await supabase.auth.mfa.listFactors()
    if (result.error) throw result.error
    setFactors(
      result.data.all.filter((factor) => factor.factor_type === "totp"),
    )
  }
  useEffect(() => {
    void refresh()
      .catch((error) => setError(error.message))
      .finally(() => setLoading(false))
  }, [])
  async function action(operation: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      await operation()
      await refresh()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update account security.",
      )
    } finally {
      setBusy(false)
    }
  }
  async function enroll() {
    const result = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Krahila ${crypto.randomUUID().slice(0, 8)}`,
      issuer: "KRAHILA Clothing",
    })
    if (result.error) throw result.error
    setEnrollment({ id: result.data.id, ...result.data.totp })
    setCode("")
  }
  async function verify(event: FormEvent) {
    event.preventDefault()
    if (!enrollment) return
    await action(async () => {
      const result = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollment.id,
        code,
      })
      if (result.error) throw result.error
      setEnrollment(null)
      setCode("")
      setMessage("Authenticator verified and enabled for future sign-ins.")
    })
  }
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Account security</h2>
      <p className="mb-3">
        Your role comes from your administrator account. Set up an authenticator
        app to add a verification code to sign-in.
      </p>
      {error && (
        <p role="alert" className="mb-3 text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mb-3 text-[#006b47]">
          {message}
        </p>
      )}
      {loading && <p role="status">Loading security settings…</p>}
      {!loading && factors.length === 0 && (
        <p className="mb-3">No authenticator is enrolled.</p>
      )}
      {factors.map((factor) => (
        <div key={factor.id} className="mb-3 flex flex-wrap items-center gap-3">
          <span>
            {factor.friendly_name || "Authenticator"} · {factor.status}
          </span>
          <button
            className="secondary text-red-700"
            disabled={busy}
            onClick={() => {
              if (
                !window.confirm("Remove this authenticator from your account?")
              )
                return
              void action(async () => {
                const result = await supabase.auth.mfa.unenroll({
                  factorId: factor.id,
                })
                if (result.error) throw result.error
                if (enrollment?.id === factor.id) setEnrollment(null)
                setMessage("Authenticator removed from your account.")
              })
            }}
          >
            Remove authenticator
          </button>
        </div>
      ))}
      {!enrollment && (
        <button
          className="secondary"
          disabled={busy || loading}
          onClick={() => void action(enroll)}
        >
          Set up authenticator
        </button>
      )}
      {enrollment && (
        <form onSubmit={verify} className="mt-4 max-w-md">
          <p>
            Scan this QR code in your authenticator app, then verify the code.
            Keep the setup key private.
          </p>
          <img
            className="my-3 size-48"
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.qr_code)}`}
            alt="Authenticator setup QR code"
          />
          <Field label="Manual setup key">
            <input className="input" readOnly value={enrollment.secret} />
          </Field>
          <Field label="Verification code">
            <input
              className="input"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <button className="primary" disabled={busy}>
              Verify authenticator
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  const result = await supabase.auth.mfa.unenroll({
                    factorId: enrollment.id,
                  })
                  if (result.error) throw result.error
                  setEnrollment(null)
                  setCode("")
                })
              }
            >
              Cancel setup
            </button>
          </div>
        </form>
      )}
    </Card>
  )
}
