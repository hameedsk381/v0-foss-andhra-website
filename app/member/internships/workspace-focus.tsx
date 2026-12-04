"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"

export function WorkspaceFocus() {
  const pathname = usePathname()
  const focus = useSearchParams().get("focus")
  useEffect(() => {
    if (!focus || !/^(activity|reports|placement|tasks|task|check-in|correction)-[a-z0-9_-]+$/i.test(focus)) return
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(focus)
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
