"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { ActivityEntry } from "./activity-log"

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
const clockFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })
const fields = [
  ["taskId", "Related task"], ["minutes", "Minutes"], ["workDone", "Work done"], ["outcome", "Outcome"], ["evidenceUrl", "Evidence link"],
] as const
type Field = (typeof fields)[number][0]
type Draft = Record<Field, string>
type Punch = { date: Date; clockIn: Date | null; clockOut: Date | null; correction: string | null }

const toDraft = (entry?: ActivityEntry): Draft => ({
  taskId: entry?.taskId ?? "", minutes: entry ? String(entry.minutes) : "", workDone: entry?.workDone ?? "",
  outcome: entry?.outcome ?? "", evidenceUrl: entry?.evidenceUrl ?? "",
})

function attendanceLabel(entry?: Punch) {
  if (!entry?.clockIn) return "No clock-in"
  const start = clockFormat.format(new Date(entry.clockIn))
  return entry.clockOut ? `${start} to ${clockFormat.format(new Date(entry.clockOut))}` : `${start} · Missing clock-out`
}

export function WeeklyActivity({ id, weekStart, today, entries, attendance, tasks = [], editable, attendanceLink = false }: {
  id: string
  weekStart: string
  today: string
  entries: ActivityEntry[]
  attendance: Punch[]
  tasks?: { id: string; title: string }[]
  editable?: { first: string; last: string }
  attendanceLink?: boolean
}) {
  const router = useRouter()
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()
  const [saving, setSaving] = useState(false)
  const [mobileDay, setMobileDay] = useState(today)
  const days = Array.from({ length: 7 }, (_, index) => new Date(Date.parse(weekStart) + index * 86400000).toISOString().slice(0, 10))
  const saved = new Map(entries.map((entry) => [entry.date, entry]))
  const punches = new Map(attendance.map((entry) => [new Date(entry.date).toISOString().slice(0, 10), entry]))
  const dirty = Object.entries(drafts).filter(([date, row]) => fields.some(([key]) => toDraft(saved.get(date))[key] !== row[key]))
  const total = days.reduce((sum, date) => sum + (saved.get(date)?.minutes ?? 0), 0)

  async function saveWeek() {
    if (!dirty.length || saving) return
    const validation: Record<string, string> = {}
    const rows = dirty.map(([date, row]) => {
      const minutes = Number(row.minutes)
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) validation[`${date}.minutes`] = "Enter 1 to 1440 minutes."
      if (!row.workDone.trim()) validation[`${date}.workDone`] = "Describe the work."
      if (!row.outcome.trim()) validation[`${date}.outcome`] = "Describe the outcome."
      if (row.evidenceUrl.trim()) {
        try {
          if (!["http:", "https:"].includes(new URL(row.evidenceUrl.trim()).protocol)) throw Error()
        } catch { validation[`${date}.evidenceUrl`] = "Enter an HTTP or HTTPS link." }
      }
      return { ...row, date, minutes }
    })
    setErrors(validation)
    setNotice(undefined)
    if (Object.keys(validation).length) {
      setMobileDay(Object.keys(validation)[0].split(".")[0])
      setNotice({ text: "Fix the highlighted cells, then save the week.", error: true })
      return
    }
    setSaving(true)
    try {
      const response = await fetch(`/api/member/internships/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activity_week", rows }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        const mapped: Record<string, string> = {}
        for (const [path, message] of Object.entries(body?.fields ?? {})) {
          const match = /^rows\.(\d+)\.(\w+)$/.exec(path)
          if (match && rows[Number(match[1])] && typeof message === "string") mapped[`${rows[Number(match[1])].date}.${match[2]}`] = message
        }
        setErrors(mapped)
        const firstError = Object.keys(mapped)[0]
        if (firstError) setMobileDay(firstError.split(".")[0])
        throw Error(body?.error ?? "Could not save the week.")
      }
      setNotice({ text: `Saved ${rows.length} ${rows.length === 1 ? "day" : "days"} of activity.`, error: false })
      setDrafts({})
      router.refresh()
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Could not save the week.", error: true })
    } finally {
      setSaving(false)
    }
  }

  return <section aria-label="Weekly activity" className="space-y-3">
    <div className="space-y-1">
      <h3 className="text-lg font-semibold">Weekly activity</h3>
      <p className="text-sm text-muted-foreground">Week of {dateFormat.format(new Date(weekStart))} · {total} minutes saved</p>
      {editable && <p className="text-sm text-muted-foreground">Save one row per day. Saved entries prefill the weekly check-in. Use Tab between cells or Alt and an arrow key to move through the grid.</p>}
    </div>
    <div className="lg:overflow-x-auto">
      <table className="block w-full text-sm lg:table lg:min-w-[920px] lg:border-collapse">
        <thead className="sr-only lg:not-sr-only lg:table-header-group">
          <tr className="border-b bg-muted/40 text-left">
            {["Date", "Attendance (IST)", ...fields.map(([, label]) => label)].map((label) => <th key={label} scope="col" className="p-2 font-semibold">{label}</th>)}
          </tr>
        </thead>
        <tbody className="block space-y-3 lg:table-row-group">
          {days.map((date) => {
            const entry = saved.get(date)
            const row = drafts[date] ?? toDraft(entry)
            const punch = punches.get(date)
            const canEdit = !!editable && date >= editable.first && date <= editable.last
            const day = dateFormat.format(new Date(date))
            return <tr key={date} className="block space-y-2 rounded-lg border p-3 align-top lg:table-row lg:space-y-0 lg:rounded-none lg:border-0 lg:border-b lg:p-0">
              <th scope="row" className="block text-left font-semibold lg:table-cell lg:w-24 lg:p-2">
                {day}{!entry && canEdit && <span className="block text-xs font-normal text-muted-foreground">Activity missing</span>}
                <button type="button" className="block min-h-11 rounded-sm px-1 text-sm font-medium text-primary underline lg:hidden"
                  aria-expanded={mobileDay === date} onClick={() => setMobileDay(mobileDay === date ? "" : date)}>
                  {mobileDay === date ? "Hide details" : canEdit ? "Edit day" : "View day"}
                </button>
              </th>
              <td className="block text-muted-foreground lg:table-cell lg:w-28 lg:p-2">
                <span className="font-medium lg:hidden">Attendance · </span>{date > today ? "Upcoming" : attendanceLabel(punch)}
                {punch?.correction === "pending" && <span className="block text-xs">Correction pending</span>}
                {attendanceLink && canEdit && !punch?.clockOut && punch?.correction !== "pending" &&
                  <a href={`#attendance-${id}`} className="block text-primary underline">Open attendance</a>}
              </td>
              {fields.map(([key, label], column) => {
                const fieldId = `${id}-${date}-${key}`
                const error = errors[`${date}.${key}`]
                const shared = {
                  id: fieldId, value: row[key], disabled: saving, "aria-label": `${label} · ${day}`, "aria-invalid": !!error,
                  "aria-describedby": error ? `${fieldId}-error` : undefined,
                  onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
                    const value = event.target.value
                    setDrafts((previous) => ({ ...previous, [date]: { ...(previous[date] ?? toDraft(entry)), [key]: value } }))
                    setErrors((previous) => { const next = { ...previous }; delete next[`${date}.${key}`]; return next })
                  },
                }
                return <td key={key} className={`${mobileDay === date ? "block" : "hidden"} break-words lg:table-cell lg:p-2`} onKeyDown={(event) => {
                  if (!event.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return
                  const rowOffset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
                  const colOffset = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0
                  const target = document.getElementById(`${id}-${days[days.indexOf(date) + rowOffset]}-${fields[column + colOffset]?.[0]}`)
                  if (target) { event.preventDefault(); target.focus() }
                }}>
                  <label htmlFor={canEdit ? fieldId : undefined} className="mb-1 block font-medium lg:sr-only">{label}</label>
                  {canEdit ? key === "taskId" ? (
                    <select {...shared} className="min-h-11 w-full rounded-md border bg-background px-2 lg:max-w-32"><option value="">General work</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select>
                  ) : key === "workDone" || key === "outcome" ? (
                    <Textarea {...shared} rows={2} maxLength={2000} className="min-w-0 lg:min-w-32" />
                  ) : (
                    <Input {...shared} type={key === "minutes" ? "number" : "url"} maxLength={key === "evidenceUrl" ? 500 : undefined} min={key === "minutes" ? 1 : undefined} max={key === "minutes" ? 1440 : undefined} className={key === "minutes" ? "lg:w-20" : "lg:min-w-32"} />
                  ) : key === "evidenceUrl" && entry?.evidenceUrl ? (
                    <a href={entry.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">Open evidence</a>
                  ) : <span className="whitespace-pre-wrap text-muted-foreground">{key === "taskId" ? entry?.taskTitle ?? (entry ? "General work" : "—") : row[key] || "—"}</span>}
                  {error && <p id={`${fieldId}-error`} className="mt-1 text-xs text-destructive">{error}</p>}
                </td>
              })}
            </tr>
          })}
        </tbody>
      </table>
    </div>
    {editable && <Button type="button" className="min-h-11" disabled={saving || dirty.length === 0} onClick={() => void saveWeek()}>
      {saving ? "Saving…" : dirty.length ? `Save week · ${dirty.length} changed` : "Save week"}
    </Button>}
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-sm text-destructive" : "text-sm text-primary"}>{notice.text}</p>}
  </section>
}
