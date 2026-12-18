'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'

export function CustomerSession() {
  const pathname = usePathname()
  const router = useRouter()
  useEffect(() => {
    let disposed = false
    let authenticated = false
    let pending = false
    let deadline = Infinity
    let lastInteraction = 0
    let lastReportedInteraction = 0
    let nextActivityReport = 0
    let expiryTimer: ReturnType<typeof setTimeout>

    async function sync(activity = false) {
      if (pending || disposed) return
      pending = true
      const reportedInteraction = lastInteraction
      try {
        const response = await fetch('/api/session', {
          method: activity ? 'POST' : 'GET',
          cache: 'no-store',
        })
        if (!response.ok) return
        const session = await response.json()
        if (disposed) return
        const wasAuthenticated = authenticated
        authenticated = session.authenticated === true
        if (!authenticated) {
          clearTimeout(expiryTimer)
          if (wasAuthenticated) window.location.replace('/')
          return
        }
        deadline = session.idleExpiresAt
        if (activity) {
          lastReportedInteraction = reportedInteraction
          nextActivityReport = Date.now() + 60000
        }
        clearTimeout(expiryTimer)
        expiryTimer = setTimeout(() => void sync(false), Math.max(1000, deadline - Date.now()))
        if (session.refreshed && pathname === '/account') router.refresh()
      } catch {
        // A temporary connection failure is retried without extending activity.
      } finally {
        pending = false
      }
    }
    function interaction() {
      if (!authenticated) return
      if (Date.now() >= deadline) {
        void sync(false)
        return
      }
      lastInteraction = Date.now()
      if (Date.now() >= nextActivityReport) void sync(true)
    }
    function checkOnReturn() {
      if (!document.hidden) void sync(false)
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']
    events.forEach((event) => window.addEventListener(event, interaction, { passive: true }))
    window.addEventListener('focus', checkOnReturn)
    document.addEventListener('visibilitychange', checkOnReturn)
    void sync(false)
    const timer = setInterval(() => {
      if (authenticated)
        void sync(Date.now() < deadline && lastInteraction > lastReportedInteraction)
    }, 30000)
    return () => {
      disposed = true
      clearInterval(timer)
      clearTimeout(expiryTimer)
      events.forEach((event) => window.removeEventListener(event, interaction))
      window.removeEventListener('focus', checkOnReturn)
      document.removeEventListener('visibilitychange', checkOnReturn)
    }
  }, [pathname, router])
  return null
}
