"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"

export function WorkspaceFocus() {
  const pathname = usePathname()
  const focus = useSearchParams().get("focus")
  useEffect(() => {
    if (!focus || !/^(activity|reports|placement|tasks)-[a-z0-9]+$/i.test(focus)) return
    const frame = requestAnimationFrame(() => document.getElementById(focus)?.scrollIntoView({ block: "start" }))
    return () => cancelAnimationFrame(frame)
  }, [focus, pathname])
  return null
}
