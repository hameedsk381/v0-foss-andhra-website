"use client"

import { useState } from "react"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { INTERNSHIP_ONBOARDING, INTERNSHIP_TASKS } from "@/lib/internships"
import { updateOnboardingTask } from "./actions"

export function InternshipChecklist({
  id,
  progress,
}: {
  id: string
  progress: Record<(typeof INTERNSHIP_TASKS)[number], boolean>
}) {
  const [pending, setPending] = useState("")
  const [error, setError] = useState("")
  const completed = INTERNSHIP_TASKS.filter((task) => progress[task]).length

  async function toggle(task: (typeof INTERNSHIP_TASKS)[number]) {
    setPending(task)
    setError("")
    try {
      const form = new FormData()
      form.set("id", id)
      form.set("task", task)
      form.set("done", String(!progress[task]))
      await updateOnboardingTask(form)
    } catch {
      setError("Could not save your progress. Please try again.")
    } finally {
      setPending("")
    }
  }

  return (
    <section className="space-y-2" aria-label="Onboarding checklist">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Onboarding checklist</h2>
        <span className="text-sm text-muted-foreground" aria-live="polite">{completed} of {INTERNSHIP_TASKS.length} complete</span>
      </div>
      <ul className="divide-y rounded-lg border">
        {INTERNSHIP_TASKS.map((task) => (
          <li key={task}>
            <Button type="button" variant="ghost" aria-pressed={progress[task]} disabled={!!pending} onClick={() => void toggle(task)} className="h-auto min-h-11 w-full justify-start gap-3 whitespace-normal text-left">
              <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${progress[task] ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>
                {progress[task] && <Check className="h-3.5 w-3.5" />}
              </span>
              {INTERNSHIP_ONBOARDING[task]}
            </Button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  )
}
