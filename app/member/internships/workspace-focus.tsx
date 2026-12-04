"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"

export function WorkspaceFocus() {
  const pathname = usePathname()
  const focus = useSearchParams().get("focus")
  useEffect(() => {
    if (!focus || !/^(attendance|activity|reports|late-report|placement|tasks|task|check-in|correction)-[a-z0-9_-]+$/i.test(focus)) return
    const frame = requestAnimationFrame(() => {
      const clock = focus.startsWith("attendance-") ? document.getElementById(focus.replace("attendance-", "clock-")) : null
      const placement = focus.startsWith("late-report-") ? document.getElementById(focus.replace("late-report-", "placement-")) : null
      const target = clock ?? document.getElementById(focus) ?? placement
      if (!target) return
      for (let parent: HTMLElement | null = target; parent; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true
      }
      target.scrollIntoView({ block: "start" })
      const control = target.querySelector("summary") ?? target
      control.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [focus, pathname])
  return null
}
