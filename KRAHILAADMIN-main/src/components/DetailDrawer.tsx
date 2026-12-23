import { ReactNode, useEffect, useId, useRef } from "react"

export function DetailDrawer({
  title,
  description,
  onClose,
  children,
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    const trigger = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    dialog?.showModal()
    document.body.style.overflow = "hidden"
    return () => {
      dialog?.close()
      document.body.style.overflow = previousOverflow
      if (trigger?.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const bounds = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose()
      }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-[660px] overflow-y-auto border-0 border-l border-[#e2e2df] bg-white p-0 text-[#111] shadow-2xl backdrop:bg-black/30"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#e2e2df] bg-white px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={titleId} className="break-words text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 text-xs text-[#777]">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label="Close details"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#e2e2df] text-lg hover:bg-[#f5f5f4]"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="p-5 text-[11px] sm:p-6">{children}</div>
    </dialog>
  )
}
