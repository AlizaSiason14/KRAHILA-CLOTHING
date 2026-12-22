import test from "node:test"
import assert from "node:assert/strict"
import { verifiedAdminAccess } from "../src/lib/admin-access.ts"

function client({
  role = "admin",
  aal = "aal1",
  next = "aal1",
  user = true,
  factors = [{ id: "totp-1", status: "verified" }],
  error = null,
} = {}) {
  return {
    auth: {
      getUser: async () => ({
        data: {
          user: user
            ? {
                id: "user",
                app_metadata: { role },
                user_metadata: { role: "admin" },
                factors: [],
              }
            : null,
        },
      }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: aal, nextLevel: next },
          error,
        }),
        listFactors: async () => ({ data: { totp: factors } }),
      },
    },
  }
}

test("admin access uses verified app metadata and rejects logged-out and customer accounts", async () => {
  assert.equal(
    (await verifiedAdminAccess(client({ role: "customer" }))).user,
    null,
  )
  assert.equal((await verifiedAdminAccess(client({ user: false }))).user, null)
  assert.equal((await verifiedAdminAccess(client())).user.id, "user")
})

test("enrolled authenticator must be verified before allowing the dashboard", async () => {
  assert.equal(
    (await verifiedAdminAccess(client({ next: "aal2" }))).factorId,
    "totp-1",
  )
  assert.equal(
    (await verifiedAdminAccess(client({ aal: "aal2", next: "aal2" }))).factorId,
    null,
  )
  await assert.rejects(
    verifiedAdminAccess(client({ next: "aal2", factors: [] })),
    /requires a verification method/,
  )
  await assert.rejects(
    verifiedAdminAccess(
      client({ error: { message: "Assurance unavailable" } }),
    ),
    /Assurance unavailable/,
  )
})

// A factor added in another session must also require a challenge.
test("verified user factors take priority over stale session factor data", async () => {
  const mock = client()
  mock.auth.getUser = async () => ({
    data: {
      user: {
        id: "user",
        app_metadata: { role: "admin" },
        factors: [{ id: "totp-1", status: "verified" }],
      },
    },
  })
  assert.equal((await verifiedAdminAccess(mock)).factorId, "totp-1")
})
