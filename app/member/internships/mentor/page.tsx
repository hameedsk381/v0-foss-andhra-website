import Link from "next/link"
import { redirect } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { internshipReminderWindow, placementOverlapsWeek } from "@/lib/internship-reminder-policy"
import { formatLongDate } from "@/lib/internship-offer"
import { ACTIVITY_PAGE_SIZE, INTERNSHIP_STATUS_LABELS, internshipActivitySummary, internshipCheckInSummary, internshipStatus, internshipWeekStart } from "@/lib/internships"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"
import { InternshipCheckIns } from "../check-ins"
import { InternshipActivityLog } from "../activity-log"
import { WeeklyActivity } from "../weekly-activity"
import { memberRecordEmail } from "@/lib/member/workspace-access"
import { InternshipAttendance } from "../attendance"
import { InstallWorkspace } from "../install-workspace"
import { InternshipTasks } from "../tasks"
import { InternshipProjectBoard } from "../project-board"

export const dynamic = "force-dynamic"

export default async function InternshipMentorPage() {
  const member = await getCurrentMember()
  if (!member) redirect("/login")

  const email = memberRecordEmail(member.email)
  const mentor = { email, status: "approved" }
  if (!(await prisma.mentorProfile.findFirst({ where: mentor, select: { id: true } }))) redirect("/member")

  const records = await prisma.internship.findMany({
    where: { mentor, NOT: { email } },
    orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { startDate: "desc" }, { id: "asc" }],
    include: {
      attendance: { orderBy: { date: "desc" } },
      application: { select: { status: true } },
      checkIns: { orderBy: [{ feedbackAt: { sort: "asc", nulls: "first" } }, { weekStart: "desc" }] },
      activities: { orderBy: { activityDate: "desc" }, take: ACTIVITY_PAGE_SIZE, include: { task: { select: { title: true } } } },
      tasks: { orderBy: [{ dueDate: "asc" }, { id: "asc" }], include: { milestone: { include: { project: { select: { name: true, archivedAt: true } } } } } },
      projects: { include: { project: { include: { milestones: { orderBy: { dueDate: "asc" } } } } } },
    },
  })
  const { today, previousWeek } = internshipReminderWindow(new Date())
  const projects = [...new Map(records.flatMap((record) => record.projects.map(({ project }) => [project.id, project] as const))).values()]
  const weekStart = internshipWeekStart(today).toISOString().slice(0, 10)
  const reviewable = records.filter((record) => ["active", "ended"].includes(internshipStatus(record, today)))
  const attendanceQueue = reviewable.flatMap((record) => {
    return record.attendance.filter((entry) => entry.correction === "pending")
      .map(({ id, date }) => ({ id, date, name: record.name }))
  }).sort((a, b) => +a.date - +b.date)
  const taskQueue = reviewable.flatMap((record) => {
    return record.tasks.filter((task) => task.status === "in_review" && !task.milestone?.project.archivedAt).map((task) => ({ ...task, intern: record.name }))
  }).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
  const blockedTasks = reviewable.flatMap((record) => {
    return record.tasks.filter((task) => task.blocker && task.status !== "done" && !task.milestone?.project.archivedAt)
      .map((task) => ({ ...task, intern: record.name }))
  })
  const pending = reviewable.flatMap((record) => record.checkIns
    .filter((entry) => !entry.feedbackAt)
    .map((entry) => ({ ...entry, name: record.name })))
    .sort((a, b) => +a.updatedAt - +b.updatedAt)
  const missedReports = reviewable.filter((record) => placementOverlapsWeek(record, previousWeek)
    && !record.checkIns.some((entry) => entry.weekStart.getTime() === previousWeek.getTime()))
  const queueCount = pending.length + taskQueue.length + blockedTasks.length + attendanceQueue.length + missedReports.length

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mentor workspace</h1>
          <p className="text-sm text-muted-foreground">Assign tasks and review submissions, daily activity, and weekly check-ins.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <InstallWorkspace />
        </div>
      </header>
      <Card>
        <CardHeader><CardTitle>Review queue · {queueCount}</CardTitle><a href="#assigned-interns" className="text-sm text-primary underline">Jump to assigned interns</a></CardHeader>
        <CardContent>
          {missedReports.length > 0 && (
            <section aria-label="Missed weekly check-ins" className="mb-4 rounded-lg border p-3">
              <p className="font-semibold">Missed check-ins for the week of {formatLongDate(previousWeek)}</p>
              <ul className="mt-2 divide-y">
                {missedReports.map((record) => <li key={record.id} className="py-2 text-sm">
                  <Link href={`#placement-${record.id}`} className="text-primary underline">{record.name}</Link>
                </li>)}
              </ul>
            </section>
          )}
          {blockedTasks.length > 0 && <ul aria-label="Blocked tasks" className="mb-3 divide-y">
            {blockedTasks.map((task) => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div className="min-w-0"><p className="break-words"><strong>{task.title}</strong> · {task.intern}</p>
                <p className="break-words text-muted-foreground">{task.blocker}</p></div>
              <Button asChild variant="outline" className="min-h-11"><Link href={`?focus=task-${task.id}`}>Open blocked task</Link></Button>
            </li>)}
          </ul>}
          {attendanceQueue.length > 0 && <ul aria-label="Attendance corrections waiting for review" className="mb-3 divide-y">
            {attendanceQueue.map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span>{entry.name} · Attendance for {formatLongDate(entry.date)}</span>
              <Button asChild variant="outline" className="min-h-11"><Link href={`?focus=correction-${entry.id}`}>Review attendance</Link></Button>
            </li>)}
          </ul>}
          {taskQueue.length ? <ul aria-label="Tasks waiting for review" className="mb-3 divide-y">
            {taskQueue.map((task) => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span><strong>{task.title}</strong> · {task.intern}<br /><span className="text-muted-foreground">Task due {formatLongDate(task.dueDate)} · Updated {formatLongDate(task.updatedAt)}</span></span>
              <Button asChild variant="outline" className="min-h-11"><Link href={`?focus=task-${task.id}`}>Review task</Link></Button>
            </li>)}
          </ul> : <p className="mb-3 text-sm text-muted-foreground">No tasks waiting for review.</p>}
          {pending.length ? <ul className="divide-y">
            {pending.map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span>{entry.name} · Check-in for {formatLongDate(entry.weekStart)}{entry.weekStart < internshipWeekStart(today) && " · Prior week"}<br /><span className="text-muted-foreground">Updated {formatLongDate(entry.updatedAt)}</span></span>
              <Button asChild variant="outline" size="sm"><Link href={`?focus=check-in-${entry.id}`}>Review check-in</Link></Button>
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">No check-ins waiting for review.</p>}
        </CardContent>
      </Card>
      <div id="assigned-interns" className="scroll-mt-20"><h2 className="text-lg font-semibold">Assigned interns · {records.length}</h2></div>
      <InternshipProjectBoard projects={projects} tasks={records.flatMap((record) => record.tasks.map((task) => ({ ...task, assignee: record.name })))} today={today} teamView />
      {records.length === 0 && <Card><CardContent className="p-5 text-sm text-muted-foreground">No interns assigned yet.</CardContent></Card>}
      {records.map((record) => {
        const status = internshipStatus(record, today)
        return (
          <Card key={record.id} id={`placement-${record.id}`} className="scroll-mt-20">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>{record.name}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">{record.title}{record.department ? ` · ${record.department}` : ""}</p>
                </div>
                <Badge variant={status === "active" ? "default" : "secondary"}>{INTERNSHIP_STATUS_LABELS[status]}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{formatLongDate(record.startDate)}{record.endDate ? ` to ${formatLongDate(record.endDate)}` : ""}</p>
            </CardHeader>
            <CardContent className="space-y-5">
              <InternshipAttendance id={record.id} today={today.toISOString().slice(0, 10)} entries={record.attendance}
                canReview={status === "active" || status === "ended"} />
              <div id={`tasks-${record.id}`} tabIndex={-1} className="scroll-mt-20">
                <InternshipTasks id={record.id} today={today.toISOString().slice(0, 10)}
                  tasks={record.tasks.map((task) => ({ ...task, dueDate: task.dueDate.toISOString().slice(0, 10) }))}
                  canAssign={status === "active" || status === "upcoming"} canReview={status === "active" || status === "ended"}
                  milestones={record.projects.flatMap(({ project }) => project.archivedAt ? [] : project.milestones
                    .filter((milestone) => milestone.dueDate >= (record.startDate > today ? record.startDate : today))
                    .map((milestone) => ({ id: milestone.id, label: `${project.name} · ${milestone.title}` })))}
                  firstDueDate={(record.startDate > today ? record.startDate : today).toISOString().slice(0, 10)}
                  lastDueDate={record.endDate?.toISOString().slice(0, 10)} />
              </div>
              <div id={`activity-${record.id}`} className="scroll-mt-20 space-y-4">
                <WeeklyActivity id={record.id} weekStart={weekStart} today={today.toISOString().slice(0, 10)}
                  entries={record.activities.map(internshipActivitySummary)} attendance={record.attendance} />
                {record.activities.length > 0 && <details className="rounded-lg border px-3">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Earlier activity</summary>
                  <InternshipActivityLog id={record.id} weekStart={weekStart} entries={record.activities.map(internshipActivitySummary)} />
                </details>}
              </div>
              <div id={`reports-${record.id}`} className="scroll-mt-20"><InternshipCheckIns id={record.id} entries={record.checkIns.map(internshipCheckInSummary)}
                canReview={status === "active" || status === "ended"} recommended={!!record.recommendedAt} /></div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
