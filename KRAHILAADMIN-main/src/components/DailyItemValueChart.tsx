import { type MouseEvent, useEffect, useId, useRef, useState } from "react"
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
  const root = useRef<HTMLDivElement>(null)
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
  const multiple = overlaps.length > 1
  const dateLabel = day
    ? new Intl.DateTimeFormat("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${day.day}T00:00:00Z`))
    : ""

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      ) {
        setSelection(null)
        setPinned(false)
      }
    }
    document.addEventListener("pointerdown", dismiss)
    return () => document.removeEventListener("pointerdown", dismiss)
  }, [])

  function inspect(event: MouseEvent<HTMLDivElement>) {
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
    setSelection((current) =>
      current?.day === index && current.category === closest
        ? current
        : { day: index, category: closest },
    )
  }

  function dismissBubble() {
    setSelection(null)
    setPinned(false)
  }

  function closeDetails(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    plot.current?.focus({ preventScroll: true })
    dismissBubble()
  }

  function renderBubble(index: number, floating: boolean) {
    if (!active || !day) return null
    const item = categories[index]
    return (
      <div
        key={item.name}
        id={`${tooltipId}-${index}`}
        role="tooltip"
        aria-live={floating ? "polite" : undefined}
        className={`pointer-events-none cursor-default rounded-xl p-3 text-xs shadow-xl ${
          floating ? "absolute z-20 w-[220px] max-w-full" : "min-w-0"
        }`}
        style={{
          ...(floating
            ? {
                left: `clamp(0px, calc(${(x(active.day) / 600) * 100}% - 110px), calc(100% - 220px))`,
                ...(y(active.day, active.category) > 65
                  ? { top: 0 }
                  : { bottom: 0 }),
              }
            : {}),
          backgroundColor: item.color,
          color: bubbleTextColor(item.color),
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium">{dateLabel} · UTC</p>
          {floating && (
            <button
              type="button"
              aria-label="Close chart details"
              className="pointer-events-auto -mr-1 -mt-1 grid size-6 shrink-0 place-items-center rounded hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-current"
              onClick={closeDetails}
            >
              ×
            </button>
          )}
        </div>
        <p
          className="mt-1 line-clamp-2 break-words font-semibold"
          title={item.name}
        >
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
      onMouseLeave={() => {
        if (!pinned && !root.current?.contains(document.activeElement))
          setSelection(null)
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
          active
            ? ` ${overlaps.map((index) => `${tooltipId}-${index}`).join(" ")}`
            : ""
        }`}
        tabIndex={0}
        className="relative mt-3 h-[180px] w-full cursor-crosshair rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#006b47]"
        onMouseMove={(event) => {
          if (!pinned && !(event.target as Element).closest('[role="tooltip"]'))
            inspect(event)
        }}
        onClick={(event) => {
          if ((event.target as Element).closest('[role="tooltip"]')) {
            setPinned(true)
            return
          }
          plot.current?.focus({ preventScroll: true })
          inspect(event)
          setPinned(true)
        }}
        onFocus={(event) => {
          if (event.target === plot.current && days.length && categories.length)
            setSelection(
              (current) => current || { day: days.length - 1, category: 0 },
            )
        }}
        onBlur={(event) => {
          if (!root.current?.contains(event.relatedTarget) && !pinned)
            setSelection(null)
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
              setPinned((current) => !current)
              break
            default:
              return
          }
          event.preventDefault()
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
            {!multiple && renderBubble(active.category, true)}
          </>
        )}
      </div>
      <div
        className="mt-1 flex justify-between gap-2 text-[9px] text-[#777]"
        aria-hidden="true"
      >
        <span>{days[0]?.day}</span>
        <span>{days[days.length - 1]?.day}</span>
      </div>
      {multiple && active && (
        <div
          role="group"
          aria-label="Overlapping chart points"
          aria-live="polite"
          className="mt-3"
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold text-[#555]">
              {overlaps.length} categories at this point
            </p>
            <button
              type="button"
              aria-label="Close chart details"
              className="grid size-7 shrink-0 place-items-center rounded border border-[#e2e2df] text-sm text-[#555] hover:bg-[#f5f5f4]"
              onClick={closeDetails}
            >
              ×
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 2xl:grid-cols-4">
            {overlaps.map((index) => renderBubble(index, false))}
          </div>
        </div>
      )}
      <p id={hintId} className="mt-2 text-[10px] text-[#777]">
        Hover for details. Click or tap a point to keep details open.
        <span className="sr-only">
          {" "}
          Focus the chart and use Left or Right to change date, Up or Down to
          change category, Home or End to jump dates, and Escape to close
          details.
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
                    setSelection({ day: indexOfDay, category: index })
                    setPinned(true)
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
