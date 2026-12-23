import { useCallback, useEffect, useRef, useState } from "react"
import { fetchPurchaseHistory } from "./purchases"
import { PurchaseOrder, Supplier } from "../types"

export function usePurchaseHistory(
  purchases: PurchaseOrder[],
  suppliers: Supplier[],
) {
  const [history, setHistory] =
    useState<Awaited<ReturnType<typeof fetchPurchaseHistory>>>({
      purchases: [],
      suppliers: [],
    })
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState("")
  const historyRequest = useRef(0)
  const refreshHistory = useCallback(async () => {
    const request = ++historyRequest.current
    setHistoryLoading(true)
    setHistoryError("")
    try {
      const result = await fetchPurchaseHistory()
      if (request === historyRequest.current) setHistory(result)
    } catch (error) {
      if (request === historyRequest.current) {
        setHistory({ purchases: [], suppliers: [] })
        setHistoryError(
          error instanceof Error
            ? error.message
            : "Unable to load purchase history.",
        )
      }
    } finally {
      if (request === historyRequest.current) setHistoryLoading(false)
    }
  }, [])
  useEffect(() => {
    void refreshHistory()
    return () => {
      historyRequest.current++
    }
  }, [refreshHistory])
  const allPurchases = [
    ...new Map(
      [...purchases, ...history.purchases].map((purchase) => [
        purchase.id,
        purchase,
      ]),
    ).values(),
  ]
  const allSuppliers = new Map(
    [...suppliers, ...history.suppliers].map((supplier) => [
      supplier.id,
      supplier,
    ]),
  )
  const remoteIds = new Set(history.purchases.map((purchase) => purchase.id))
  return {
    allPurchases,
    allSuppliers,
    remoteIds,
    historyLoading,
    historyError,
    refreshHistory,
  }
}
