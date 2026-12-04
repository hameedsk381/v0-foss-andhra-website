"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Entry = {
  id: string
  date: Date
  clockIn: Date | null
  clockOut: Date | null
  requestedIn: Date | null
  requestedOut: Date | null
  correction: string | null
  reason: string | null
  reviewNote: string | null
}

const dayKey = (value: Date) => new Date(value).toISOString().slice(0, 10)
const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })
const displayTime = (value: Date | null) => value ? time.format(new Date(value)) : "—"

export function InternshipAttendance({ id, today, entries, canClock, canRequest, canReview, first, last, compact }: {
  id: string
  today: string
  entries: Entry[]
  compact?: boolean
  canClock?: boolean
  canRequest?: boolean
  canReview?: boolean
  first?: string
  last?: string
}) {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()
  useEffect(() => setReady(true), [])
  const current = entries.find((entry) => dayKey(entry.date) === today)
  const history = canReview ? [...entries.filter((entry) => entry.correction === "pending"), ...entries.filter((entry) => entry.correction !== "pending")] : entries

  async function save(data: object, message: string) {
    if (!ready || pending) return
    setNotice(undefined)
    setPending(true)
    try {
      const response = await fetch(`/api/member/internships/${id}/attendance`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error ?? "Could not save attendance.")
      }
      setNotice({ text: message, error: false })
      router.refresh()
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Could not save attendance.", error: true })
    } finally {
      setPending(false)
    }
  }

  return (
    <section id={compact ? undefined : `attendance-${id}`} tabIndex={compact ? undefined : -1} aria-labelledby={`attendance-title-${compact ? "today-" : ""}${id}`} className="scroll-mt-20 space-y-3 rounded-xl border bg-card p-4">
      <h3 id={`attendance-title-${compact ? "today-" : ""}${id}`} className="text-lg font-semibold">{compact ? "Clock in or out" : "Attendance"}</h3>
      {canClock && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 p-3">
        <div>
          <p className="text-sm font-semibold">Today · {today} IST</p>
          <p className="text-sm text-muted-foreground">{current?.clockOut ? `Clocked in at ${displayTime(current.clockIn)} and out at ${displayTime(current.clockOut)}` : current?.clockIn ? `Clocked in at ${displayTime(current.clockIn)}` : "Ready to clock in"}</p>
        </div>
        {!current?.clockOut && current?.correction !== "pending" && <Button className="min-h-11 w-full sm:w-auto" type="button" disabled={!ready || pending}
          onClick={() => void save({ action: current?.clockIn ? "clock_out" : "clock_in" }, current?.clockIn ? "Clock-out recorded." : "Clock-in recorded.")}>
          {pending ? "Saving…" : current?.clockIn ? "Clock out" : "Clock in"}
        </Button>}
        {current?.correction === "pending" && <p className="text-sm text-muted-foreground">Today’s correction is awaiting review.</p>}
      </div>}
      {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-sm text-destructive" : "text-sm text-primary"}>{notice.text}</p>}
      {canRequest && <details className="rounded-lg border px-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Request an attendance correction</summary>
        <form method="post" className="space-y-3 border-t py-3" onSubmit={(event) => {
          event.preventDefault()
          void save({ ...Object.fromEntries(new FormData(event.currentTarget)), action: "request" }, "Correction sent to your mentor.")
        }}>
          <p className="text-sm text-muted-foreground">Enter both times for the same day in IST, including any time already recorded correctly.</p>
          <fieldset disabled={!ready || pending} className="space-y-3">
            <label className="block space-y-1 text-sm">Attendance date<Input type="date" name="date" required min={first} max={last ?? today} defaultValue={last ?? today} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">Start time<Input type="time" name="start" required /></label>
              <label className="block space-y-1 text-sm">Finish time<Input type="time" name="end" required /></label>
            </div>
            <label className="block space-y-1 text-sm">What needs correcting?<Textarea name="reason" required maxLength={1000} rows={2} /></label>
            <Button className="min-h-11">Send correction request</Button>
          </fieldset>
        </form>
      </details>}
      {!compact && (history.length > 0 ? <details open={canReview && history.some((entry) => entry.correction === "pending")} className="rounded-lg border px-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Attendance history · {history.filter((entry) => entry.correction === "pending").length} awaiting review</summary>
        <ul className="divide-y border-t">
          {history.map((entry) => <li key={entry.id} id={`correction-${entry.id}`} tabIndex={-1} className="scroll-mt-20 space-y-2 py-3 text-sm">
            <p className="font-semibold">{dayKey(entry.date)} · {displayTime(entry.clockIn)} to {displayTime(entry.clockOut)} IST</p>
            {entry.correction && <p>Correction {entry.correction === "pending" ? "awaiting review" : entry.correction}</p>}
            {entry.requestedIn && entry.requestedOut && <p className="text-muted-foreground">Requested times {displayTime(entry.requestedIn)} to {displayTime(entry.requestedOut)} IST</p>}
            {entry.reason && <p className="whitespace-pre-wrap break-words text-muted-foreground">{entry.reason}</p>}
            {entry.reviewNote && <p className="whitespace-pre-wrap break-words">Mentor response · {entry.reviewNote}</p>}
            {canReview && entry.correction === "pending" && <form method="post" onSubmit={(event) => {
              event.preventDefault()
              void save({ ...Object.fromEntries(new FormData(event.currentTarget)), action: "review", date: dayKey(entry.date) }, "Attendance correction reviewed.")
            }}>
              <fieldset className="space-y-2" disabled={!ready || pending}>
                <label className="block space-y-1">Decision<select name="decision" required defaultValue="" className="block min-h-11 w-full rounded-md border bg-background px-2">
                  <option value="" disabled>Choose a decision</option><option value="approved">Approve corrected times</option><option value="declined">Decline correction</option>
                </select></label>
                <label className="block space-y-1">Note to intern<Textarea name="note" required maxLength={1000} rows={2} /></label>
                <Button className="min-h-11">Save decision</Button>
              </fieldset>
            </form>}
          </li>)}
        </ul>
      </details> : <p className="text-sm text-muted-foreground">No attendance recorded yet.</p>)}
    </section>
  )
}
