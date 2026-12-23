import { useEffect } from "react"
import { supabase } from "../lib/supabase"

export function AdminInactivity({
  notify,
}: {
  notify: (message: string) => void
}) {
  useEffect(() => {
    const idleLimit = 3 * 60 * 60 * 1000
    let lastActivity = 0
    let activeUser: string | null = null
    let timer: ReturnType<typeof setTimeout>

    function checkIdle() {
      clearTimeout(timer)
      if (!activeUser) return
      const remaining = idleLimit - (Date.now() - lastActivity)
      if (remaining <= 0) {
        activeUser = null
        notify("You were signed out after three hours of inactivity.")
        void supabase.auth.signOut({ scope: "local" })
        return
      }
      timer = setTimeout(checkIdle, remaining)
    }
    function activity() {
      if (!activeUser) return
      if (Date.now() - lastActivity >= idleLimit) {
        checkIdle()
        return
      }
      lastActivity = Date.now()
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user.app_metadata?.role === "admin") {
        if (activeUser !== session.user.id) {
          activeUser = session.user.id
          lastActivity = Date.now()
          checkIdle()
        }
      } else {
        activeUser = null
        clearTimeout(timer)
      }
    })
    const events = [
      "pointerdown",
      "pointermove",
      "keydown",
      "scroll",
      "touchstart",
    ]
    events.forEach((event) =>
      window.addEventListener(event, activity, { passive: true }),
    )
    window.addEventListener("focus", checkIdle)
    document.addEventListener("visibilitychange", checkIdle)
    return () => {
      clearTimeout(timer)
      data.subscription.unsubscribe()
      events.forEach((event) => window.removeEventListener(event, activity))
      window.removeEventListener("focus", checkIdle)
      document.removeEventListener("visibilitychange", checkIdle)
    }
  }, [notify])
  return null
}
