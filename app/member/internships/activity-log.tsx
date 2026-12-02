"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ACTIVITY_PAGE_SIZE, type internshipActivitySummary } from "@/lib/internships"

export type ActivityEntry = ReturnType<typeof internshipActivitySummary>

const displayDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })

function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return hours ? `${hours}h${remainder ? ` ${remainder}m` : ""}` : `${remainder}m`
}

export function InternshipActivityLog({ id, entries, weekStart, editable, admin = false, startExpanded = false }: {
  id: string
  entries: ActivityEntry[]
  weekStart: string
  editable?: { first: string; last: string }
  admin?: boolean
  startExpanded?: boolean
}) {
  const router = useRouter()
  const [selectedDate, setSelectedDate] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [older, setOlder] = useState<ActivityEntry[]>([])
  const [hasMore, setHasMore] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [historyError, setHistoryError] = useState("")
  const date = editable && selectedDate >= editable.first && selectedDate <= editable.last ? selectedDate : editable?.last ?? ""
  const existing = entries.find((entry) => entry.date === date)
  const thisWeek = entries.filter((entry) => entry.date >= weekStart)
  const minutes = thisWeek.reduce((total, entry) => total + entry.minutes, 0)
  const recentDates = new Set(entries.map((entry) => entry.date))
  const history = [...entries, ...older.filter((entry) => !recentDates.has(entry.date))]

  async function loadOlder() {
    const before = history[history.length - 1]?.date
    if (!before || loadingOlder) return
    setLoadingOlder(true)
    setHistoryError("")
    try {
      const audience = admin ? "admin" : "member"
      const response = await fetch(`/api/${audience}/internships/${id}/activity?before=${before}`)
      if (!response.ok) throw new Error()
      const result = await response.json()
      setOlder((previous) => [...previous, ...result.entries])
      setHasMore(result.hasMore)
    } catch {
      setHistoryError("Could not load older entries. Please try again.")
    } finally {
      setLoadingOlder(false)
    }
  }

  async function save(form: FormData) {
    if (!editable || pending) return
    setPending(true)
    setError("")
    setMessage("")
    try {
      const response = await fetch(`/api/member/internships/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "activity",
          date,
          minutes: Number(form.get("minutes")),
          workDone: form.get("workDone"),
          outcome: form.get("outcome"),
          evidenceUrl: String(form.get("evidenceUrl") ?? "").trim(),
        }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error || "Could not save the activity")
      }
      setMessage("Activity saved.")
      router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the activity")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h3 className="font-semibold">Daily activity</h3>
        <p className="text-sm text-muted-foreground">
          This week: {thisWeek.length} {thisWeek.length === 1 ? "day" : "days"} reported · {duration(minutes)} logged
        </p>
      </div>
      {editable && (
        <details className="rounded-lg border bg-card" open={startExpanded}>
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold">Log or edit an activity</summary>
          <form className="space-y-3 border-t p-3" onSubmit={(event) => {
            event.preventDefault()
            void save(new FormData(event.currentTarget))
          }}>
            <p className="text-sm text-muted-foreground">Add one summary per day. You can edit entries for the current week.</p>
            <fieldset className="space-y-3" disabled={pending}>
              <label className="block space-y-1 text-sm">
                <span>Work date (IST)</span>
                <Input type="date" value={date} min={editable.first} max={editable.last} required onChange={(event) => {
                  setSelectedDate(event.target.value)
                  setError("")
                  setMessage("")
                }} />
              </label>
              <div key={date} className="space-y-3">
                <label className="block space-y-1 text-sm">
                  <span>Time spent in minutes</span>
                  <Input name="minutes" type="number" min={1} max={1440} step={1} required placeholder="e.g. 90" defaultValue={existing?.minutes} />
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Work done</span>
                  <Textarea name="workDone" required maxLength={2000} rows={2} defaultValue={existing?.workDone} />
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Outcome or what you learned</span>
                  <Textarea name="outcome" required maxLength={2000} rows={2} defaultValue={existing?.outcome} />
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Link to work or evidence (optional)</span>
                  <Input type="url" name="evidenceUrl" maxLength={500} placeholder="https://" defaultValue={existing?.evidenceUrl ?? ""} />
                </label>
              </div>
              <Button type="submit" className="min-h-11">{pending ? "Saving…" : existing ? "Update activity" : "Save activity"}</Button>
            </fieldset>
            {message && <p role="status" className="text-sm text-primary">{message}</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </form>
        </details>
      )}
      {entries.length > 0 ? (
        <details open={!startExpanded} className="rounded-lg border bg-card">
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold">Activity history</summary>
          <div className="space-y-2 border-t p-3">
          {history.map((entry) => (
            <details key={entry.date} className="rounded-lg border px-3 text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-medium">
                {displayDate.format(new Date(`${entry.date}T00:00:00.000Z`))} · {duration(entry.minutes)}
              </summary>
              <dl className="space-y-2 pb-3">
                <div><dt className="font-medium">Work done</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{entry.workDone}</dd></div>
                <div><dt className="font-medium">Outcome</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{entry.outcome}</dd></div>
              </dl>
              {entry.evidenceUrl && <a className="mb-3 inline-block text-primary underline" href={entry.evidenceUrl} target="_blank" rel="noopener noreferrer">Open evidence</a>}
            </details>
          ))}
          {entries.length >= ACTIVITY_PAGE_SIZE && hasMore && (
            <Button type="button" variant="outline" size="sm" disabled={loadingOlder} onClick={() => void loadOlder()}>
              {loadingOlder ? "Loading…" : "Load older entries"}
            </Button>
          )}
          {historyError && <p role="alert" className="text-sm text-destructive">{historyError}</p>}
          </div>
        </details>
      ) : <p className="text-sm text-muted-foreground">No daily activities logged yet.</p>}
    </section>
  )
}
