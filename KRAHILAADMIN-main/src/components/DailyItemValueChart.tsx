import {
  type MouseEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { formatMoney } from "../store"

interface Category {
  name: string
  color: string
}
interface Day {
  day: string
  values: Record<string, number>
}
interface Selection {
  day: number
  category: number
}

function bubbleTextColor(color: string) {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(color.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 >
    0.179
    ? "#111111"
    : "#ffffff"
}

export function DailyItemValueChart({
  days,
  categories,
  currencySymbol,
}: {
  days: Day[]
  categories: Category[]
  currencySymbol: string
}) {
  const [selection, setSelection] = useState<Selection | null>(null)
  const [pinned, setPinned] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const hideTimer = useRef<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{
    left: number
    top: number
    arrow: number
    above: boolean
  } | null>(null)
  const plot = useRef<HTMLDivElement>(null)
  const hintId = useId()
  const tooltipId = useId()
  const max = Math.max(1, ...days.flatMap((day) => Object.values(day.values)))
  const x = (index: number) => 8 + (index * 577) / Math.max(1, days.length - 1)
  const y = (day: number, category: number) =>
    125 - ((days[day].values[categories[category].name] || 0) / max) * 98
  const active =
    selection && days[selection.day] && categories[selection.category]
      ? selection
      : null
  const category = active ? categories[active.category] : null
  const day = active ? days[active.day] : null
  // Dots are 6 CSS pixels across in the 180px-tall plot. Keep the original
  // value for every category whose marker touches the selected marker.
  const overlaps = active
    ? categories
        .map((_, index) => index)
        .filter(
          (index) =>
            (Math.abs(y(active.day, index) - y(active.day, active.category)) *
              180) /
              135 <=
            6,
        )
    : []
  const dateLabel = day
    ? new Intl.DateTimeFormat("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${day.day}T00:00:00Z`))
    : ""

  const detailsOpen = (pinned || previewing) && !!active
  const anchorX = active ? x(active.day) : 0
  const anchorY = active ? y(active.day, active.category) : 0
  useLayoutEffect(() => {
    if (!detailsOpen) {
      setPosition(null)
      return
    }
    function placeCloud() {
      if (!plot.current || !popup.current) return
      const chart = plot.current.getBoundingClientRect()
      const cloud = popup.current.getBoundingClientRect()
      const pointX = chart.left + (anchorX / 600) * chart.width
      const pointY = chart.top + (anchorY / 135) * chart.height
      // A pinned cloud follows its point, then closes when that point leaves view.
      if (
        pointY < 0 ||
        pointY > window.innerHeight ||
        pointX < 0 ||
        pointX > window.innerWidth
      ) {
        dismissBubble()
        return
      }
      const padding = 12
      const gap = 14
      const aboveSpace = pointY - padding - gap
      const belowSpace = window.innerHeight - pointY - padding - gap
      const above =
        cloud.height <= aboveSpace ||
        (cloud.height > belowSpace && aboveSpace >= belowSpace)
      const left = Math.max(
        padding,
        Math.min(
          pointX - cloud.width / 2,
          window.innerWidth - cloud.width - padding,
        ),
      )
      const desiredTop = above ? pointY - cloud.height - gap : pointY + gap
      const top = Math.max(
        padding,
        Math.min(desiredTop, window.innerHeight - cloud.height - padding),
      )
      const next = {
        left,
        top,
        above,
        arrow: Math.max(16, Math.min(cloud.width - 16, pointX - left)),
      }
      setPosition((current) =>
        current?.left === next.left &&
        current.top === next.top &&
        current.above === next.above &&
        current.arrow === next.arrow
          ? current
          : next,
      )
    }
    placeCloud()
    const observer = new ResizeObserver(placeCloud)
    if (plot.current) observer.observe(plot.current)
    if (popup.current) observer.observe(popup.current)
    window.addEventListener("resize", placeCloud)
    window.addEventListener("scroll", placeCloud, true)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", placeCloud)
      window.removeEventListener("scroll", placeCloud, true)
    }
  }, [detailsOpen, anchorX, anchorY, overlaps.length, days])

  useEffect(() => {
    if (!detailsOpen) return
    function outside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      ) {
        dismissBubble()
      }
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [detailsOpen])

  useEffect(() => () => cancelHide(), [])

  function cancelHide() {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = null
  }

  function inspect(event: MouseEvent<HTMLDivElement>, pin = true) {
    if (!days.length || !categories.length) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const localX = ((event.clientX - bounds.left) / bounds.width) * 600
    const localY = ((event.clientY - bounds.top) / bounds.height) * 135
    const index = Math.max(
      0,
      Math.min(
        days.length - 1,
        Math.round(((localX - 8) / 577) * (days.length - 1)),
      ),
    )
    // Retain the selected category when several series share the same value.
    let closest = active?.category || 0
    for (let candidate = 0; candidate < categories.length; candidate++) {
      if (
        Math.abs(y(index, candidate) - localY) <
        Math.abs(y(index, closest) - localY)
      )
        closest = candidate
    }
    // Empty chart space must not open details for a nearby point.
    const distance = Math.hypot(
      ((localX - x(index)) / 600) * bounds.width,
      ((localY - y(index, closest)) / 135) * bounds.height,
    )
    if (distance > 10) {
      dismissBubble()
      return
    }
    cancelHide()
    setSelection((current) =>
      current?.day === index && current.category === closest
        ? current
        : { day: index, category: closest },
    )
    setPreviewing(!pin)
    if (pin) setPinned(true)
  }

  function dismissBubble() {
    cancelHide()
    setSelection(null)
    setPinned(false)
    setPreviewing(false)
  }

  function closeDetails(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    plot.current?.focus({ preventScroll: true })
    dismissBubble()
  }

  function renderBubble(index: number) {
    if (!active || !day) return null
    const item = categories[index]
    return (
      <div
        key={item.name}
        id={`${tooltipId}-${index}`}
        role="group"
        aria-label={`${item.name} item value`}
        className="min-w-0 rounded-2xl p-3 text-xs"
        style={{
          backgroundColor: item.color,
          color: bubbleTextColor(item.color),
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium">{dateLabel} · UTC</p>
        </div>
        <p className="mt-1 line-clamp-2 break-words font-semibold">
          {item.name}
        </p>
        <p className="mt-1 break-words text-xl font-bold">
          {formatMoney(day.values[item.name] || 0, currencySymbol)}
        </p>
        <p className="mt-1 text-[10px]">Item value · before tax</p>
      </div>
    )
  }

  return (
    <div
      ref={root}
      className="min-w-0"
      onPointerEnter={cancelHide}
      onPointerLeave={() => {
        if (!pinned && previewing) {
          cancelHide()
          // Give the pointer time to cross the small gap into the cloud.
          hideTimer.current = window.setTimeout(dismissBubble, 120)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault()
          plot.current?.focus({ preventScroll: true })
          dismissBubble()
        }
      }}
    >
      <div
        ref={plot}
        role="group"
        aria-label="Interactive daily item value chart"
        aria-roledescription="interactive line chart"
        aria-describedby={`${hintId}${
          detailsOpen
            ? ` ${overlaps.map((index) => `${tooltipId}-${index}`).join(" ")}`
            : ""
        }`}
        aria-controls={detailsOpen ? tooltipId : undefined}
        tabIndex={0}
        className="relative mt-3 h-[180px] w-full cursor-crosshair rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#006b47]"
        onPointerMove={(event) => {
          if (!pinned && event.pointerType !== "touch") inspect(event, false)
        }}
        onClick={(event) => {
          plot.current?.focus({ preventScroll: true })
          inspect(event)
        }}
        onBlur={(event) => {
          if (!root.current?.contains(event.relatedTarget) && !pinned)
            dismissBubble()
        }}
        onKeyDown={(event) => {
          if (
            event.target !== plot.current ||
            !days.length ||
            !categories.length
          )
            return
          const current = active || { day: days.length - 1, category: 0 }
          const next = { ...current }
          switch (event.key) {
            case "ArrowLeft":
              next.day = Math.max(0, current.day - 1)
              break
            case "ArrowRight":
              next.day = Math.min(days.length - 1, current.day + 1)
              break
            case "ArrowUp":
              next.category =
                (current.category + categories.length - 1) % categories.length
              break
            case "ArrowDown":
              next.category = (current.category + 1) % categories.length
              break
            case "Home":
              next.day = 0
              break
            case "End":
              next.day = days.length - 1
              break
            case "Enter":
            case " ":
              setPinned(true)
              break
            default:
              return
          }
          event.preventDefault()
          cancelHide()
          setPreviewing(false)
          setSelection(next)
        }}
      >
        <svg
          viewBox="0 0 600 135"
          preserveAspectRatio="none"
          className="pointer-events-none h-full w-full"
          role="img"
          aria-label="Daily sales trend"
        >
          {[15, 43, 71, 99, 127].map((level) => (
            <line
              key={level}
              x1="8"
              x2="585"
              y1={level}
              y2={level}
              stroke="#ecece8"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {active && (
            <line
              x1={x(active.day)}
              x2={x(active.day)}
              y1="8"
              y2="127"
              stroke="#aaa"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {categories.map((category, categoryIndex) => (
            <polyline
              key={category.name}
              fill="none"
              stroke={category.color}
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              points={days
                .map((_, index) => `${x(index)},${y(index, categoryIndex)}`)
                .join(" ")}
            />
          ))}
        </svg>
        {categories.map((category, categoryIndex) =>
          days.map((day, index) => (
            <span
              key={`${category.name}-${day.day}`}
              aria-hidden="true"
              className="pointer-events-none absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${(x(index) / 600) * 100}%`,
                top: `${(y(index, categoryIndex) / 135) * 100}%`,
                backgroundColor: category.color,
              }}
            />
          )),
        )}
        {active && category && day && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
              style={{
                left: `${(x(active.day) / 600) * 100}%`,
                top: `${(y(active.day, active.category) / 135) * 100}%`,
                backgroundColor: category.color,
                boxShadow: `0 0 0 3px ${category.color}44`,
              }}
            />
          </>
        )}
      </div>
      {detailsOpen && (
        <div
          ref={popup}
          id={tooltipId}
          role="group"
          aria-label="Chart point popup"
          onPointerEnter={cancelHide}
          aria-live="polite"
          className={`fixed z-40 cursor-default ${
            pinned ? "pointer-events-auto" : "pointer-events-none"
          }`}
          style={{
            width:
              overlaps.length > 1
                ? "min(448px, calc(100vw - 24px))"
                : "min(240px, calc(100vw - 24px))",
            left: position?.left ?? 0,
            top: position?.top ?? 0,
            visibility: position ? "visible" : "hidden",
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-3 rotate-45"
            style={{
              left: (position?.arrow ?? 16) - 6,
              ...(position?.above ? { bottom: -6 } : { top: -6 }),
              backgroundColor:
                overlaps.length > 1 ? "#ffffff" : category?.color,
            }}
          />
          <div
            className={`relative rounded-2xl shadow-2xl ${
              overlaps.length > 1 ? "bg-white p-1.5 ring-1 ring-black/10" : ""
            }`}
          >
            <button
              type="button"
              aria-label="Close chart details"
              className="pointer-events-auto absolute -right-2 -top-2 z-10 grid size-7 place-items-center rounded-full border border-[#e2e2df] bg-white text-base text-[#333] shadow-sm hover:bg-[#f5f5f4] focus-visible:outline-2 focus-visible:outline-[#006b47]"
              onClick={closeDetails}
            >
              ×
            </button>
            <div className="max-h-[calc(100dvh-40px)] overflow-y-auto rounded-xl overscroll-contain">
              <div
                className={`grid gap-1.5 ${
                  overlaps.length > 1 ? "grid-cols-2" : "grid-cols-1"
                }`}
              >
                {overlaps.map((index) => renderBubble(index))}
              </div>
            </div>
          </div>
        </div>
      )}
      <div
        className="mt-1 flex justify-between gap-2 text-[9px] text-[#777]"
        aria-hidden="true"
      >
        <span>{days[0]?.day}</span>
        <span>{days[days.length - 1]?.day}</span>
      </div>
      <p id={hintId} className="mt-2 text-[10px] text-[#777]">
        Hover over a point for details. Click or tap to keep the cloud open.
        <span className="sr-only">
          {" "}
          Focus the chart and use Left or Right to change date, Up or Down to
          change category, Home or End to jump dates, Enter or Space to open,
          and Escape to close details.
        </span>
      </p>
      <div className="mt-3 border-t border-[#e2e2df] pt-3">
        <p className="mb-2 text-[10px] font-semibold text-[#555]">
          CATEGORY LEGEND · SELECT TO INSPECT
        </p>
        <ul
          aria-label="Daily item value legend"
          className="grid min-w-0 gap-x-4 gap-y-2 text-[11px] text-[#333] sm:grid-cols-2"
        >
          {categories.map((category, index) => (
            <li key={category.name} className="min-w-0">
              <button
                type="button"
                aria-label={`Inspect ${category.name}`}
                className="flex w-full min-w-0 items-start gap-2 rounded px-1 py-1 text-left outline-offset-2 hover:bg-[#f5f5f4] focus-visible:outline-2 focus-visible:outline-[#006b47]"
                onClick={() => {
                  let indexOfDay = active?.day ?? days.length - 1
                  if (!active)
                    for (let day = days.length - 1; day >= 0; day--) {
                      if (days[day].values[category.name]) {
                        indexOfDay = day
                        break
                      }
                    }
                  if (days.length) {
                    cancelHide()
                    setPreviewing(false)
                    setSelection({ day: indexOfDay, category: index })
                  }
                }}
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-0.5 w-5 shrink-0 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
                <span className="min-w-0 break-words">{category.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
