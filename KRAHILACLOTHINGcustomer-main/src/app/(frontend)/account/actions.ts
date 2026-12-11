'use server'

import { appAuth } from '@/lib/app-auth'

export type AuthActionState = {
  error?: string
  success?: boolean
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function value(formData: FormData, name: string) {
  const field = formData.get(name)
  return typeof field === 'string' ? field.trim() : ''
}

function errorText(error: unknown) {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : ''
}

function isNetworkError(message: string) {
  return /fetch failed|network|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timed out/i.test(message)
}

function signupErrorMessage(error: unknown) {
  const message = errorText(error)
  console.error('[signup] failed:', message || error)

  if (/already registered|already exists/i.test(message)) {
    return 'An account with this email already exists. Try signing in instead.'
  }
  if (/password/i.test(message)) {
    return 'That password was not accepted. Try a longer, less common password.'
  }
  if (/rate limit|too many/i.test(message)) {
    return 'Too many attempts. Please wait a few minutes and try again.'
  }
  if (/signups? (are )?(not allowed|disabled)/i.test(message)) {
    return 'Sign-ups are currently disabled.'
  }
  if (isNetworkError(message)) {
    return 'We could not reach the account service. Check your connection and try again.'
  }
  if (/api key|apikey|jwt|invalid.*key/i.test(message)) {
    return 'Account service is not configured correctly. Please contact the store.'
  }
  return 'We could not create your account right now. Please try again.'
}

function loginErrorMessage(error: unknown) {
  const message = errorText(error)
  console.error('[login] failed:', message || error)

  if (/not confirmed/i.test(message)) {
    return 'Please confirm your email address first. Check your inbox for the link.'
  }
  if (/rate limit|too many/i.test(message)) {
    return 'Too many attempts. Please wait a few minutes and try again.'
  }
  if (isNetworkError(message)) {
    return 'We could not reach the account service. Check your connection and try again.'
  }
  if (/api key|apikey|jwt|invalid.*key/i.test(message)) {
    return 'Account service is not configured correctly. Please contact the store.'
  }
  return 'The email address or password is incorrect.'
}

export async function createAccountAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const fullName = value(formData, 'fullName')
  const email = value(formData, 'email').toLowerCase()
  const password = value(formData, 'password')
  const confirmPassword = value(formData, 'confirmPassword')

  if (fullName.length < 2) return { error: 'Enter your full name.' }
  if (!emailPattern.test(email)) return { error: 'Enter a valid email address.' }
  if (password.length < 8) return { error: 'Use at least 8 characters for your password.' }
  if (password !== confirmPassword) return { error: 'Passwords do not match.' }

  try {
    await appAuth.createAccount({ email, fullName, password })
    return { success: true }
  } catch (error) {
    return { error: signupErrorMessage(error) }
  }
}

export async function loginAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = value(formData, 'email').toLowerCase()
  const password = value(formData, 'password')

  if (!emailPattern.test(email) || !password) {
    return { error: 'Enter your email address and password.' }
  }

  try {
    await appAuth.login({ email, password })
    return { success: true }
  } catch (error) {
    return { error: loginErrorMessage(error) }
  }
}

export async function logoutAction() {
  await appAuth.logout()
}

export async function updateProfileAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const fullName = value(formData, 'fullName')

  if (fullName.length < 2) return { error: 'Enter your full name.' }
  if (fullName.length > 100) return { error: 'Keep your full name under 100 characters.' }

  try {
    await appAuth.updateProfile({ fullName })
    return { success: true }
  } catch {
    return { error: 'We could not update your profile. Please sign in again and retry.' }
  }
}

export async function updateProfileImageAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const image = formData.get('profileImage')

  if (!(image instanceof File) || image.size === 0) {
    return { error: 'Choose a profile picture to upload.' }
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) {
    return { error: 'Use a JPG, PNG, or WebP image.' }
  }
  if (image.size > 5 * 1024 * 1024) {
    return { error: 'Keep your profile picture under 5 MB.' }
  }

  try {
    await appAuth.updateProfileImage({
      data: Buffer.from(await image.arrayBuffer()),
      mimetype: image.type,
      size: image.size,
    })
    return { success: true }
  } catch {
    return { error: 'We could not update your picture. Please sign in again and retry.' }
  }
}
