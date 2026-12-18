import { AdminSignIn } from "./components/AdminSignIn"
import { useState } from "react"
import { AdminPortal } from "./components/AdminPortal"
import { CustomerPortal } from "./components/CustomerPortal"
import { StoreProvider } from "./store"
import { PortalMode } from "./types"

function App() {
  const [mode, setMode] = useState<PortalMode>("admin")
  const [toast, setToast] = useState("")

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(""), 2600)
  }

  return (
    <AdminSignIn>
      <StoreProvider>
        {mode === "customer" ? (
          <CustomerPortal
            notify={notify}
            onSwitchToAdmin={() => setMode("admin")}
          />
        ) : (
          <AdminPortal
            notify={notify}
            onSwitchToCustomer={() => setMode("customer")}
          />
        )}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#111] px-4 py-3 text-xs text-white shadow-xl">
            {toast}
          </div>
        )}
      </StoreProvider>
    </AdminSignIn>
  )
}

export default App
