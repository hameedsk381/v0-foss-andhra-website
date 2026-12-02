"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

export function ProjectForm({ action, projectId, label, children, quiet }: {
  action: string
  projectId?: string
  label: string
  children?: ReactNode
  quiet?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean }>()

  return (
    <form className="min-w-0 space-y-2" onSubmit={async (event) => {
      event.preventDefault()
      if (pending) return
      const form = event.currentTarget
      const values = Object.fromEntries(new FormData(form))
      setPending(true)
      setMessage(undefined)
      try {
        const response = await fetch("/api/admin/internship-projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...values, action, projectId }),
        })
        if (!response.ok) {
          const body = await response.json().catch(() => null)
          throw new Error(body?.error ?? "Could not save the project change.")
        }
        form.reset()
        setMessage({ text: "Saved.", error: false })
        router.refresh()
      } catch (error) {
        setMessage({ text: error instanceof Error ? error.message : "Could not save the project change.", error: true })
      } finally {
        setPending(false)
      }
    }}>
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        {children}
        <Button variant={quiet ? "outline" : "default"} className="min-h-11">{pending ? "Saving…" : label}</Button>
      </fieldset>
      {message && <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-primary"}>{message.text}</p>}
    </form>
  )
}
