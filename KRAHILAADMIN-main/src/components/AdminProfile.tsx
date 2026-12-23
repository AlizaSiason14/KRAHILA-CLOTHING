import { FormEvent, useEffect, useRef, useState } from "react"
import type { User } from "@supabase/supabase-js"
import { supabase } from "../lib/supabase"
import { Card, Field } from "./ui"
import { getImageUrl } from "../store"

async function prepareAvatar(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(
      "This profile picture could not be decoded. Choose another JPG, PNG, or WebP image.",
    )
  }
  try {
    const canvas = document.createElement("canvas")
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Unable to prepare the profile picture.")
    const edge = Math.min(bitmap.width, bitmap.height)
    context.drawImage(
      bitmap,
      (bitmap.width - edge) / 2,
      (bitmap.height - edge) / 2,
      edge,
      edge,
      0,
      0,
      256,
      256,
    )
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Unable to prepare the profile picture.")),
        "image/webp",
        0.85,
      ),
    )
  } finally {
    bitmap.close()
  }
}

export function AdminProfile({
  user,
  onSaved,
}: {
  user: User
  onSaved: (user: User) => void
}) {
  const [name, setName] = useState(String(user.user_metadata?.full_name || ""))
  const [email, setEmail] = useState(user.email || "")
  const [phone, setPhone] = useState(String(user.user_metadata?.phone || ""))
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState("")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const fileInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!photo) {
      setPreview("")
      return
    }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (!name.trim()) {
      setError("Enter your full name.")
      return
    }
    setSaving(true)
    setError("")
    setMessage("")
    try {
      let avatarUrl = user.user_metadata?.avatar_url || null
      if (photo) {
        const image = await prepareAvatar(photo)
        const path = `${user.id}/avatar-${crypto.randomUUID()}.${
          image.type === "image/webp" ? "webp" : "png"
        }`
        const uploaded = await supabase.storage
          .from("admin-profile-photos")
          .upload(path, image, { contentType: image.type, upsert: false })
        if (uploaded.error)
          throw new Error(
            `Unable to upload the profile picture. ${uploaded.error.message}`,
          )
        avatarUrl = supabase.storage
          .from("admin-profile-photos")
          .getPublicUrl(path).data.publicUrl
      }
      const emailChanged =
        email.trim().toLowerCase() !== user.email?.toLowerCase()
      const { data, error } = await supabase.auth.updateUser({
        ...(emailChanged ? { email: email.trim().toLowerCase() } : {}),
        data: {
          full_name: name.trim(),
          phone: phone.trim(),
          avatar_url: avatarUrl,
        },
      })
      if (error || !data.user)
        throw new Error(
          error?.message || "Supabase could not confirm the profile save.",
        )
      onSaved(data.user)
      setPhoto(null)
      if (fileInput.current) fileInput.current.value = ""
      setMessage(
        emailChanged
          ? "Profile saved. Check your email to confirm the email-address change."
          : "Admin profile saved.",
      )
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save the admin profile.",
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Your admin profile</h2>
      <form onSubmit={submit} aria-label="Admin profile">
        <fieldset disabled={saving}>
          <div className="mb-4 flex items-center gap-4">
            <img
              src={
                preview ||
                getImageUrl(user.user_metadata?.avatar_url || "6ab10.png")
              }
              alt="Admin profile picture"
              className="size-16 rounded-full object-cover"
            />
            <div className="min-w-0">
              <b className="break-words">
                {user.user_metadata?.full_name || user.email}
              </b>
              <p className="break-all text-[#777]">{user.email}</p>
            </div>
          </div>
          {user.new_email && user.new_email !== user.email && (
            <p className="mb-3 text-[#006b47]">
              The email change to {user.new_email} is awaiting confirmation.
            </p>
          )}
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Full name">
              <input
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                autoComplete="name"
              />
            </Field>
            <Field label="Email address">
              <input
                className="input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                maxLength={254}
                required
                autoComplete="email"
              />
            </Field>
            <Field label="Phone number">
              <input
                className="input"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                type="tel"
                maxLength={40}
                autoComplete="tel"
              />
            </Field>
            <Field label="Account role">
              <input className="input" value="Admin" readOnly />
            </Field>
          </div>
          <Field label="Profile picture">
            <input
              ref={fileInput}
              className="input h-auto py-2"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0]
                setError("")
                if (!file) return
                if (
                  !["image/jpeg", "image/png", "image/webp"].includes(file.type)
                ) {
                  setError("Choose a JPG, PNG, or WebP profile picture.")
                  event.target.value = ""
                  return
                }
                if (file.size > 2 * 1024 * 1024) {
                  setError("Profile pictures must be 2 MB or smaller.")
                  event.target.value = ""
                  return
                }
                setPhoto(file)
              }}
            />
          </Field>
          <p className="mb-3 text-[10px] text-[#777]">
            JPG, PNG, or WebP, up to 2 MB. Profile pictures are prepared at 256
            × 256 pixels. Email changes require email confirmation.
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
          <button className="primary" type="submit" disabled={saving}>
            {saving ? "Saving profile…" : "Save admin profile"}
          </button>
        </fieldset>
      </form>
    </Card>
  )
}
