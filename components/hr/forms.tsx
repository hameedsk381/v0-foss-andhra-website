"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { saveHrAdmin, saveHrMember } from "@/app/hr-actions"

export function HrForm({ action, label, values, children, member = false }: {
  action: string
  label: string
  values?: Record<string, string>
  children?: ReactNode
  member?: boolean
}) {
  const [pending, setPending] = useState(false)
  const [ready, setReady] = useState(false)
  const [result, setResult] = useState<{ success: boolean; message: string }>()
  useEffect(() => setReady(true), [])
  return (
    <form method="post" className="min-w-0 space-y-3" onSubmit={async (event) => {
      event.preventDefault()
      if (!ready || pending) return
      const form = new FormData(event.currentTarget)
      form.set("action", action)
      for (const [name, value] of Object.entries(values ?? {})) form.set(name, value)
      setPending(true)
      setResult(undefined)
      try { setResult(await (member ? saveHrMember : saveHrAdmin)(form)) }
      catch { setResult({ success: false, message: "Could not save this change. Please try again." }) }
      finally { setPending(false) }
    }}>
      <fieldset disabled={!ready || pending} className="min-w-0 space-y-3">
        {children}
        <Button type="submit" variant={children ? "default" : "outline"} className="min-h-11">{pending ? "Saving…" : label}</Button>
      </fieldset>
      {result && <p role={result.success ? "status" : "alert"} className={result.success ? "text-sm text-primary" : "text-sm text-destructive"}>{result.message}</p>}
    </form>
  )
}
