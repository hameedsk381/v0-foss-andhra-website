"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export interface InternshipTaskSummary {
  id: string
  title: string
  deliverable: string
  dueDate: string
  status: string
  progress: string | null
  evidenceUrl: string | null
  feedback: string | null
  blocker?: string | null
  milestone?: { title: string; project: { name: string; archivedAt: Date | null } } | null
}

const labels: Record<string, string> = {
  todo: "To do", in_progress: "In progress", in_review: "In review", changes_requested: "Changes requested", done: "Done",
}
const priority: Record<string, number> = { changes_requested: 0, in_progress: 1, todo: 2, in_review: 3, done: 4 }
const dateLabel = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" })

export function InternshipTasks({ id, tasks, today, mentor, canAssign, canWork, canReview, canSubmit, firstDueDate, lastDueDate, milestones = [] }: {
  id: string
  tasks: InternshipTaskSummary[]
  today: string
  mentor?: string
  canAssign?: boolean
  canWork?: boolean
  canReview?: boolean
  canSubmit?: boolean
  firstDueDate?: string
  lastDueDate?: string
  milestones?: { id: string; label: string }[]
}) {
  const router = useRouter()
  const [notice, setNotice] = useState<{ key: string; text: string; fields?: Record<string, string[]>; error?: boolean }>()
  const [pending, setPending] = useState("")
  const sorted = [...tasks].sort((a, b) => {
    const rank = (task: InternshipTaskSummary) => canReview && task.status === "in_review" ? -1 : (priority[task.status] ?? 5)
    return rank(a) - rank(b) || a.dueDate.localeCompare(b.dueDate)
  })

  async function save(event: FormEvent<HTMLFormElement>, key: string) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const fields = new FormData(form)
    if (submitter instanceof HTMLButtonElement && submitter.name) fields.set(submitter.name, submitter.value)
    const values = Object.fromEntries(fields)
    setPending(key)
    setNotice(undefined)
    try {
      const response = await fetch(`/api/member/internships/${id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(key === "assign" ? { ...values, action: "assign" } : { ...values, taskId: key }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setNotice({ key, text: result?.error ?? "Could not save the task. Please try again.", fields: result?.fields, error: true })
        return
      }
      if (key === "assign") form.reset()
      const text = key === "assign" ? "Task assigned." : values.action === "submit" ? "Task submitted for review." : values.action === "review" ? "Review saved." : values.action === "edit" ? "Task details saved." : "Progress saved."
      setNotice({ key, text })
      router.refresh()
    } catch {
      setNotice({ key, text: "Could not save the task. Please try again.", error: true })
    } finally {
      setPending("")
    }
  }

  function feedback(key: string, field?: string) {
    if (notice?.key !== key) return null
    if (field) return notice.fields?.[field]?.[0] ? <span role="alert" className="block text-destructive">{notice.fields[field][0]}</span> : null
    return <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-sm text-destructive" : "text-sm text-primary"}>{notice.text}</p>
  }

  return (
    <section className="space-y-4" aria-labelledby={`tasks-heading-${id}`}>
      <div>
        <h3 id={`tasks-heading-${id}`} className="text-lg font-semibold">{mentor ? "My tasks" : "Tasks"}</h3>
        <p className="text-sm text-muted-foreground">{tasks.length ? `${tasks.filter((task) => task.status === "done").length} of ${tasks.length} complete` : canAssign ? "Assign a deliverable and a due date." : "Assigned tasks will appear here."}{mentor && ` · Mentor: ${mentor}`}</p>
      </div>
      {canAssign && (
        <details className="rounded-lg border bg-card">
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold">Assign a task</summary>
          <form className="space-y-3 border-t p-4" onSubmit={(event) => void save(event, "assign")}>
            <fieldset disabled={!!pending} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm">Task name<Input className="h-11" name="title" required maxLength={120} />{feedback("assign", "title")}</label>
                <label className="block space-y-1 text-sm">Due date<Input className="h-11" name="dueDate" type="date" required min={firstDueDate ?? today} max={lastDueDate} />{feedback("assign", "dueDate")}</label>
              </div>
              {milestones.length > 0 && <label className="block space-y-1 text-sm">Project milestone (optional)
                <select name="milestoneId" className="block min-h-11 w-full rounded-md border bg-background px-2">
                  <option value="">General internship work</option>
                  {milestones.map((milestone) => <option key={milestone.id} value={milestone.id}>{milestone.label}</option>)}
                </select>
                {feedback("assign", "milestoneId")}
              </label>}
              <label className="block space-y-1 text-sm">What should the intern deliver?<Textarea name="deliverable" required maxLength={2000} rows={3} />{feedback("assign", "deliverable")}</label>
              <Button className="min-h-11">{pending === "assign" ? "Assigning…" : "Assign task"}</Button>
            </fieldset>
            {feedback("assign")}
          </form>
        </details>
      )}
      {sorted.length > 0 && <ul className="space-y-3">
        {sorted.map((task) => {
          const overdue = task.dueDate < today && !["done", "in_review"].includes(task.status)
          const archived = !!task.milestone?.project.archivedAt
          const editable = !archived && canWork && ["todo", "in_progress", "changes_requested"].includes(task.status)
          return (
            <li key={task.id} className="rounded-lg border bg-card">
              <details>
                <summary className="min-h-11 cursor-pointer px-4 py-3">
                  <span className="inline-flex max-w-full flex-wrap items-center gap-2 align-middle">
                    <span className="break-words text-sm font-semibold">{task.title}</span>
                    <Badge variant={task.status === "changes_requested" ? "outline" : "secondary"}>{labels[task.status] ?? task.status}</Badge>
                    {task.blocker && task.status !== "done" && <Badge variant="outline" className="text-destructive">Blocked</Badge>}
                  </span>
                  <span className={`ml-4 block text-sm ${overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}>{overdue ? "Overdue · " : "Due "}{dateLabel.format(new Date(task.dueDate))}</span>
                </summary>
                <div id={`task-${task.id}`} tabIndex={-1} className="scroll-mt-20 space-y-3 border-t p-4 text-sm">
                  {task.milestone && <p className="break-words text-muted-foreground">{task.milestone.project.name} · {task.milestone.title}</p>}
                  <div><p className="font-semibold">Deliverable</p><p className="whitespace-pre-wrap break-words text-muted-foreground">{task.deliverable}</p></div>
                  {task.blocker && !editable && <div className="rounded-lg border p-3"><p className="font-semibold text-destructive">Blocker</p><p className="whitespace-pre-wrap break-words">{task.blocker}</p></div>}
                  {task.feedback && <div className="rounded-lg bg-primary/5 p-3"><p className="font-semibold">Mentor feedback</p><p className="whitespace-pre-wrap break-words">{task.feedback}</p></div>}
                  {editable ? (
                    <form className="space-y-3" onSubmit={(event) => void save(event, task.id)}>
                      <fieldset disabled={!!pending} className="space-y-3">
                        <label className="block space-y-1">Progress and results<Textarea name="progress" defaultValue={task.progress ?? ""} placeholder="What is ready to review? What remains?" maxLength={2000} rows={3} />{feedback(task.id, "progress")}</label>
                        <label className="block space-y-1">Evidence link (optional)<Input name="evidenceUrl" type="url" className="h-11" defaultValue={task.evidenceUrl ?? ""} maxLength={500} placeholder="https://" />{feedback(task.id, "evidenceUrl")}</label>
                        <label className="block space-y-1">Blocker (optional)<Textarea name="blocker" defaultValue={task.blocker ?? ""} maxLength={1000} rows={2} placeholder="What is preventing you from continuing?" />{feedback(task.id, "blocker")}</label>
                        <div className="flex flex-wrap gap-2">
                          <Button className="min-h-11" name="action" value="progress" variant={task.progress && canSubmit ? "outline" : "default"}>Save progress</Button>
                          {canSubmit && <Button className="min-h-11" name="action" value="submit" variant={task.progress ? "default" : "outline"}>Submit for review</Button>}
                        </div>
                      </fieldset>
                    </form>
                  ) : (
                    <>
                      {task.progress && <div><p className="font-semibold">Progress and results</p><p className="whitespace-pre-wrap break-words text-muted-foreground">{task.progress}</p></div>}
                      {task.evidenceUrl && <a className="inline-flex min-h-11 items-center text-primary underline" href={task.evidenceUrl} target="_blank" rel="noopener noreferrer">Open evidence</a>}
                    </>
                  )}
                  {!archived && canReview && task.status === "in_review" && (
                    <form onSubmit={(event) => void save(event, task.id)}>
                      <fieldset disabled={!!pending} className="space-y-3">
                        <input type="hidden" name="action" value="review" />
                        <label className="block space-y-1">Review feedback<Textarea name="feedback" rows={3} maxLength={2000} placeholder="Explain any changes the intern should make." />{feedback(task.id, "feedback")}</label>
                        <div className="flex flex-wrap gap-2">
                          <Button className="min-h-11" name="decision" value="done">Approve task</Button>
                          <Button className="min-h-11" name="decision" value="changes_requested" variant="outline">Request changes</Button>
                        </div>
                      </fieldset>
                    </form>
                  )}
                  {!archived && canAssign && ["todo", "in_progress", "changes_requested"].includes(task.status) && (
                    <details className="rounded-lg border p-3">
                      <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary">Edit task details</summary>
                      <form onSubmit={(event) => void save(event, task.id)}>
                        <fieldset disabled={!!pending} className="space-y-3">
                          <input type="hidden" name="action" value="edit" />
                          <label className="block space-y-1">Task name<Input name="title" defaultValue={task.title} required maxLength={120} />{feedback(task.id, "title")}</label>
                          <label className="block space-y-1">Due date<Input name="dueDate" type="date" defaultValue={task.dueDate} required />{feedback(task.id, "dueDate")}</label>
                          <label className="block space-y-1">Deliverable<Textarea name="deliverable" defaultValue={task.deliverable} required maxLength={2000} rows={3} />{feedback(task.id, "deliverable")}</label>
                          <Button className="min-h-11">Save task details</Button>
                        </fieldset>
                      </form>
                    </details>
                  )}
                  {pending === task.id && <p role="status">Saving…</p>}
                  {feedback(task.id)}
                </div>
              </details>
            </li>
          )
        })}
      </ul>}
    </section>
  )
}
