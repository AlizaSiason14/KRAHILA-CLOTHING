import { appAuth } from '@/lib/app-auth'
import AccountClient from './AccountClient'

export default async function AccountPage() {
  const user = await appAuth.currentUser()
  const avatar = user && typeof user.avatar === 'object' ? user.avatar : null

  return (
    <AccountClient
      user={user ? {
        avatarUrl: avatar?.url ?? null,
        email: user.email,
        fullName: user.fullName,
      } : null}
    />
  )
}
