import type { SupabaseClient, User } from "@supabase/supabase-js"

export async function verifiedAdminAccess(
  client: SupabaseClient,
): Promise<{
  user: User | null
  factorId: string | null
}> {
  const result = await client.auth.getUser()
  if (result.error || !result.data.user) return { user: null, factorId: null }
  if (result.data.user.app_metadata?.role !== "admin")
    return { user: null, factorId: null }
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  if (assurance.error) throw new Error(assurance.error.message)
  const hasVerifiedFactor = result.data.user.factors?.some(
    (factor) => factor.status === "verified",
  )
  if (
    (hasVerifiedFactor || assurance.data.nextLevel === "aal2") &&
    assurance.data.currentLevel !== "aal2"
  ) {
    const factors = await client.auth.mfa.listFactors()
    if (factors.error) throw new Error(factors.error.message)
    const factor = factors.data.totp.find((item) => item.status === "verified")
    if (!factor)
      throw new Error(
        "Your account requires a verification method that this portal does not support. Contact the administrator.",
      )
    return { user: result.data.user, factorId: factor.id }
  }
  return { user: result.data.user, factorId: null }
}
