"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

export interface CheckInSummary {
  id: string
  week: string
  workDone: string
  nextSteps: string
  blockers: string | null
  feedback: string | null
  feedbackBy: string | null
}

export function InternshipCheckIns({ id, entries, week, weekStart, current, canSubmit, canReview, recommended, internView, suggestedSummary, suggestedBlockers, late }: {
  id: string
  entries: CheckInSummary[]
  week?: string
  weekStart?: string
  current?: CheckInSummary
  canSubmit?: boolean
  canReview?: boolean
  recommended?: boolean
  internView?: boolean
  suggestedSummary?: string
  suggestedBlockers?: string
  late?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [workDraft, setWorkDraft] = useState<{ week: string | undefined; value: string }>()
  const latestFeedback = internView ? entries.find((entry) => entry.feedback) : undefined

  async function save(data: object, success: string) {
    setPending(true)
    setError("")
    setMessage("")
    try {
      const response = await fetch(`/api/member/internships/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error || "Could not save the update")
      }
      setMessage(success)
      router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the update")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">{late ? "Submit last week’s check-in" : "Weekly check-ins"}</h3>
      {latestFeedback && (
        <aside className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm" aria-label="Latest mentor feedback">
          <p className="font-semibold text-primary">Latest mentor feedback</p>
          <p className="text-muted-foreground">Week of {latestFeedback.week}{latestFeedback.feedbackBy && ` · ${latestFeedback.feedbackBy}`}</p>
          <p className="whitespace-pre-wrap break-words">{latestFeedback.feedback}</p>
        </aside>
      )}
      {canSubmit && !current?.feedback && (
        <form key={week} className="space-y-3 rounded-lg border p-3" onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          void save({ action: "check-in", weekStart, workDone: form.get("workDone"), nextSteps: form.get("nextSteps"), blockers: form.get("blockers") }, "Check-in saved.")
        }}>
          <p className="text-sm font-semibold">Week of {week}{late && " · Late submission available Monday (IST)"}</p>
          {internView && <p className="text-sm text-muted-foreground">{current ? "Submitted. You can edit this report until your mentor reviews it." : suggestedSummary ? "We’ve added this week’s work. Review and edit the summary before submitting." : "Summarize this week’s progress for your mentor."}</p>}
          <div className="space-y-1 text-sm">
            <label htmlFor={`report-work-${id}-${weekStart ?? "review"}`}>Work done</label>
            <Textarea id={`report-work-${id}-${weekStart ?? "review"}`} name="workDone"
              value={workDraft && workDraft.week === weekStart ? workDraft.value : current?.workDone ?? suggestedSummary ?? ""}
              onChange={(event) => setWorkDraft({ week: weekStart, value: event.target.value })}
              required maxLength={2000} rows={suggestedSummary && !current ? 5 : 3} />
          </div>
          <label className="block space-y-1 text-sm">
            <span>Next steps</span>
            <Textarea name="nextSteps" defaultValue={current?.nextSteps} required maxLength={2000} rows={2} />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Blockers (optional)</span>
            <Textarea name="blockers" defaultValue={current ? current.blockers ?? "" : suggestedBlockers ?? ""} maxLength={2000} rows={2} />
          </label>
          <Button type="submit" className="min-h-11" disabled={pending}>{pending ? "Saving…" : current ? "Update check-in" : "Submit check-in"}</Button>
        </form>
      )}
      {entries.length === 0 && !canSubmit && <p className="text-sm text-muted-foreground">No check-ins submitted yet.</p>}
      {entries.map((entry) => (
        <details key={entry.id} id={`check-in-${entry.id}`} className="scroll-mt-20 rounded-lg border px-3 text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">
            Week of {entry.week} · {entry.feedback ? "Reviewed" : "Awaiting feedback"}
          </summary>
          <dl className="space-y-2 pb-3">
            <div><dt className="font-medium">Work done</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{entry.workDone}</dd></div>
            <div><dt className="font-medium">Next steps</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{entry.nextSteps}</dd></div>
            {entry.blockers && <div><dt className="font-medium">Blockers</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{entry.blockers}</dd></div>}
            {entry.feedback && <div>
              <dt className="font-medium">{entry.feedbackBy ? `Feedback from ${entry.feedbackBy}` : "Mentor feedback"}</dt>
              <dd className="whitespace-pre-wrap break-words text-muted-foreground">{entry.feedback}</dd>
            </div>}
          </dl>
          {canReview && (
            <form className="space-y-2 border-t py-3" onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void save({ action: "feedback", checkInId: entry.id, feedback: form.get("feedback") }, "Feedback saved.")
            }}>
              <label className="block space-y-1">
                <span className="font-medium">Mentor feedback</span>
                <Textarea name="feedback" defaultValue={entry.feedback ?? ""} required maxLength={2000} rows={2} />
              </label>
              <Button type="submit" size="sm" disabled={pending}>Save feedback</Button>
            </form>
          )}
        </details>
      ))}
      {canReview && (
        <div className="space-y-2 rounded-lg border p-3">
          <p className="text-sm text-muted-foreground">{recommended ? "Completion recommended. An admin can approve it once the internship ends." : "Recommend completion when you’ve reviewed the intern’s work."}</p>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => void save(
            { action: "recommend", recommended: !recommended },
            recommended ? "Recommendation withdrawn." : "Completion recommended.",
          )}>{recommended ? "Withdraw recommendation" : "Recommend completion"}</Button>
        </div>
      )}
      {message && <p role="status" className="text-sm text-primary">{message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  )
}
