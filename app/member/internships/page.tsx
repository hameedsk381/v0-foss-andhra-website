import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowRight, Award, CalendarDays, ClipboardList, FileText, MessageSquare } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { INTERNSHIP_REMINDER_TIMES as reminderTimes, internshipLateCheckInWeek, placementOverlapsWeek } from "@/lib/internship-reminder-policy"
import { formatLongDate } from "@/lib/internship-offer"
import { ACTIVITY_PAGE_SIZE, INTERNSHIP_STATUS_LABELS, internshipActivitySummary, internshipActivityWindow, internshipCheckInSummary, internshipStatus, internshipToday, internshipWeekStart } from "@/lib/internships"
import { memberRecordEmail } from "@/lib/member/workspace-access"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"
import { InternshipChecklist } from "./checklist"
import { InternshipCheckIns } from "./check-ins"
import { InternshipActivityLog } from "./activity-log"
import { WeeklyActivity } from "./weekly-activity"
import { InternshipAttendance } from "./attendance"
import { InstallWorkspace } from "./install-workspace"
import { PushSubscription } from "@/components/push-subscription"
import { InternshipTasks } from "./tasks"
import { InternshipProjectBoard } from "./project-board"

export const dynamic = "force-dynamic"

export default async function MemberInternshipsPage() {
  const member = await getCurrentMember()
  if (!member) redirect("/login?callbackUrl=/member/internships")

  const email = memberRecordEmail(member.email)
  const [records, mentorProfile, updates] = await Promise.all([
    prisma.internship.findMany({
      where: { email },
      orderBy: [{ startDate: "desc" }, { id: "asc" }],
      include: {
        attendance: { orderBy: { date: "desc" } },
        application: { select: { status: true } },
        mentor: { select: { name: true, headline: true, status: true } },
        certificate: { select: { code: true, status: true } },
        checkIns: { orderBy: { weekStart: "desc" }, take: 16 },
        activities: { orderBy: { activityDate: "desc" }, take: ACTIVITY_PAGE_SIZE, include: { task: { select: { title: true } } } },
        tasks: { orderBy: [{ dueDate: "asc" }, { id: "asc" }], include: { milestone: { include: { project: { select: { name: true, archivedAt: true } } } } } },
        projects: { include: { project: { include: { milestones: { orderBy: { dueDate: "asc" } } } } } },
      },
    }),
    prisma.mentorProfile.findFirst({ where: { email, status: "approved" }, select: { id: true } }),
    prisma.notification.findMany({
      where: { userId: member.id, type: { startsWith: "internship_" }, OR: [{ link: null }, { NOT: { link: { startsWith: "/member/internships/mentor" } } }] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 4,
      select: { id: true, title: true, link: true, read: true, createdAt: true },
    }),
  ])
  if (records.length === 0) redirect(mentorProfile ? "/member/internships/mentor" : "/member")
  const today = internshipToday()
  const projects = [...new Map(records.flatMap((record) => record.projects.map(({ project }) => [project.id, project] as const))).values()]
  const weekStart = internshipWeekStart(today)
  const lateWeek = internshipLateCheckInWeek(today)
  const activePlacement = records.find((record) => internshipStatus(record, today) === "active")
  const placement = activePlacement ?? records.find((record) => internshipActivityWindow(record, today))
  const weekEnd = new Date(weekStart.getTime() + 6 * 86400000)
  const loggedToday = placement?.activities.some((entry) => entry.activityDate.getTime() === today.getTime())
  const weeklyReport = placement?.checkIns.find((entry) => entry.weekStart.getTime() === weekStart.getTime())
  const openTasks = placement?.tasks.filter((task) => !task.milestone?.project.archivedAt && task.status !== "done") ?? []
  const nextTask = openTasks.find((task) => task.status === "changes_requested")
    ?? openTasks.find((task) => ["todo", "in_progress"].includes(task.status))

  const onboardingRecord = records.find((record) =>
    internshipStatus(record, today) === "upcoming"
    && !(record.reviewedOffer && record.reviewedDates && record.reviewedOffice))
  const nextAction = placement
    ? nextTask && internshipStatus(placement, today) === "active"
      ? { label: nextTask.status === "changes_requested" ? "Review requested changes" : "Open next task", href: `?focus=task-${nextTask.id}`, description: `${nextTask.title} · Due ${formatLongDate(nextTask.dueDate)}` }
      : !loggedToday && (!placement.endDate || placement.endDate >= today)
      ? { label: "Log today’s activity", href: `#activity-${placement.id}`, description: "Record what you worked on and what you learned." }
      : !weeklyReport
        ? { label: "Write this week’s check-in", href: `#reports-${placement.id}`, description: "Share your progress, next steps, and any blockers with your mentor." }
        : { label: "View this week’s check-in", href: `#reports-${placement.id}`, description: "Your check-in is submitted. Review your report and any mentor feedback." }
    : onboardingRecord
      ? { label: "Review onboarding", href: `#onboarding-${onboardingRecord.id}`, description: "Review your offer, internship dates, and reporting instructions before you start." }
      : null

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-balance text-3xl font-semibold tracking-tight">My internships</h1>
          <p className="text-sm text-muted-foreground">Track your work and stay in touch with your mentor.</p>
        </div>
        <InstallWorkspace />
      </header>

      {nextAction && (
        <section aria-labelledby="internship-next" className="rounded-xl border border-primary/20 bg-primary/5 p-4 sm:p-6">
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-primary">{formatLongDate(today)} · IST</p>
              <h2 id="internship-next" className="text-xl font-semibold">{activePlacement ? "Today’s internship work" : "Your next step"}</h2>
              <p className="text-pretty text-sm text-muted-foreground">{nextAction.description}</p>
            </div>
            {activePlacement && <InternshipAttendance key={activePlacement.id} id={activePlacement.id}
              today={today.toISOString().slice(0, 10)} entries={activePlacement.attendance} compact canClock />}
            <Button asChild className="min-h-11 w-full gap-2 sm:w-auto">
              <Link href={nextAction.href}>{nextAction.label}<ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
            </Button>
          </div>
          {placement && (
            <nav aria-label="Internship reporting" className="mt-4 grid gap-2 border-t border-primary/15 pt-2 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
              <a href={`#attendance-${placement.id}`} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                <span><span className="block font-semibold">Attendance</span><span className="text-muted-foreground">{internshipStatus(placement, today) === "active" ? "Clock in or out" : "View records"}</span></span>
              </a>
              <a href={`#tasks-${placement.id}`} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                <span><span className="block font-semibold">My tasks</span><span className="text-muted-foreground">{openTasks.length} open</span></span>
              </a>
              <a href={`#activity-${placement.id}`} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                <span><span className="block font-semibold">Log daily work</span><span className="text-muted-foreground">{placement.endDate && placement.endDate < today ? "Final week" : loggedToday ? "Logged today" : "Today’s entry is missing"}</span></span>
              </a>
              <a href={`#reports-${placement.id}`} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                <span><span className="block font-semibold">Weekly check-in</span><span className="text-muted-foreground">{weeklyReport?.feedbackAt ? "Mentor feedback available" : weeklyReport ? "Awaiting mentor review" : `Due ${formatLongDate(weekEnd)} IST`}</span></span>
              </a>
            </nav>
          )}
        </section>
      )}
      <InternshipProjectBoard projects={projects} tasks={records.flatMap((record) => record.tasks)} today={today} />
      {records.map((record) => {
        const status = internshipStatus(record, today)
        const activityWindow = internshipActivityWindow(record, today)
        const current = record.checkIns.find((entry) => entry.weekStart.getTime() === weekStart.getTime())
        const lateReport = lateWeek && (status === "active" || status === "ended") && placementOverlapsWeek(record, lateWeek)
          && !record.checkIns.some((entry) => entry.weekStart.getTime() === lateWeek.getTime()) ? lateWeek : null
        const suggestedSummary = [
          ...record.activities.filter((entry) => entry.activityDate >= weekStart && entry.activityDate <= today).reverse()
            .map((entry) => `• ${entry.task ? `${entry.task.title}: ` : ""}${entry.workDone} → ${entry.outcome}`),
          ...record.tasks.filter((task) => task.progressUpdatedAt && task.progressUpdatedAt >= weekStart && task.progress)
            .map((task) => `• ${task.title}: ${task.progress}`),
        ].join("\n").slice(0, 2000)
        const suggestedBlockers = record.tasks.filter((task) => task.blocker && task.status !== "done")
          .map((task) => `${task.title}: ${task.blocker}`).join("\n").slice(0, 2000)
        const canSubmit = !record.completedAt && status !== "cancelled" && record.startDate <= today
          && (!record.endDate || weekStart <= record.endDate)
        const showCompletion = status === "completed" || status === "ended"
          || (status === "active" && (record.endDate ? record.endDate <= today : !!record.recommendedAt))
        const completionMessage = status === "completed"
          ? record.certificate?.status === "active" ? "Your certificate is ready." : "Your certificate is unavailable. Contact the internship team for help."
          : record.mentor?.status !== "approved" ? "Waiting for an approved mentor to be assigned."
          : record.recommendedAt ? "Your mentor has recommended completion. Admin approval is next."
          : "Waiting for your mentor to recommend completion."
        return (
          <Card key={record.id} id={`placement-${record.id}`} className="scroll-mt-20">
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="break-words text-xl">{record.department ?? record.title}</CardTitle>
                  {record.department && <p className="mt-1 break-words text-sm text-muted-foreground">Original offer: {record.title}</p>}
                </div>
                <Badge variant={status === "active" ? "default" : "secondary"}>{INTERNSHIP_STATUS_LABELS[status]}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {(status === "active" || status === "ended" || record.attendance.length > 0) && (
                <InternshipAttendance id={record.id} today={today.toISOString().slice(0, 10)} entries={record.attendance}
                  canClock={status === "active" && record.id !== activePlacement?.id} canRequest={(status === "active" || status === "ended") && record.mentor?.status === "approved"}
                  first={record.startDate.toISOString().slice(0, 10)}
                  last={(record.endDate && record.endDate < today ? record.endDate : today).toISOString().slice(0, 10)} />
              )}
              <div id={`tasks-${record.id}`} tabIndex={-1} className="scroll-mt-20">
                <InternshipTasks id={record.id} today={today.toISOString().slice(0, 10)}
                  tasks={record.tasks.map((task) => ({ ...task, dueDate: task.dueDate.toISOString().slice(0, 10) }))}
                  mentor={record.mentor?.name ?? "Awaiting assignment"} canWork={status === "active"} canSubmit={record.mentor?.status === "approved"} />
              </div>
              <dl className="grid gap-3 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Starts</dt><dd>{formatLongDate(record.startDate)}</dd></div>
                <div><dt className="text-muted-foreground">Ends</dt><dd>{record.endDate ? formatLongDate(record.endDate) : "To be confirmed"}</dd></div>
              </dl>
              <div className="rounded-lg border p-3 text-sm">
                <p className="font-semibold">Mentor</p>
                <p className="text-muted-foreground">{record.mentor ? `${record.mentor.name} · ${record.mentor.headline}` : "A mentor hasn’t been assigned yet."}</p>
              </div>
              {status !== "cancelled" && status !== "completed" && (
                <details id={`onboarding-${record.id}`} className="scroll-mt-20 rounded-lg border" open={!(record.reviewedOffer && record.reviewedDates && record.reviewedOffice)}>
                  <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-medium">Onboarding · {[record.reviewedOffer, record.reviewedDates, record.reviewedOffice].filter(Boolean).length} of 3 complete</summary>
                  <div className="px-4 pb-4">
                    <InternshipChecklist id={record.id} progress={{
                      reviewedOffer: record.reviewedOffer,
                      reviewedDates: record.reviewedDates,
                      reviewedOffice: record.reviewedOffice,
                    }} />
                  </div>
                </details>
              )}
              {(activityWindow || record.activities.length > 0) && (
                <div id={`activity-${record.id}`} tabIndex={-1} className="scroll-mt-20 space-y-4 border-t pt-5">
                  <WeeklyActivity key={weekStart.toISOString()} id={record.id} weekStart={weekStart.toISOString().slice(0, 10)}
                    today={today.toISOString().slice(0, 10)} entries={record.activities.map(internshipActivitySummary)}
                    attendance={record.attendance} tasks={record.tasks} attendanceLink editable={activityWindow ? {
                      first: activityWindow.firstDate.toISOString().slice(0, 10),
                      last: activityWindow.lastDate.toISOString().slice(0, 10),
                    } : undefined} />
                  {record.activities.length > 0 && <details className="rounded-lg border px-3">
                    <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Earlier activity</summary>
                    <InternshipActivityLog id={record.id} weekStart={weekStart.toISOString().slice(0, 10)} entries={record.activities.map(internshipActivitySummary)} />
                  </details>}
                </div>
              )}
              {lateReport && (
                <div id={`late-report-${record.id}`} tabIndex={-1} className="scroll-mt-20 border-t pt-5">
                  <InternshipCheckIns id={record.id} entries={[]} week={formatLongDate(lateReport)}
                    weekStart={lateReport.toISOString().slice(0, 10)} canSubmit internView late
                    suggestedSummary={record.activities.filter((entry) => entry.activityDate >= lateReport && entry.activityDate < weekStart)
                      .reverse().map((entry) => `• ${entry.workDone} → ${entry.outcome}`).join("\n").slice(0, 2000)} />
                </div>
              )}
              {(canSubmit || !!record.checkIns.length) && (
                <div id={`reports-${record.id}`} tabIndex={-1} className="scroll-mt-20 border-t pt-5"><InternshipCheckIns id={record.id} entries={record.checkIns.map(internshipCheckInSummary)}
                  week={formatLongDate(weekStart)} weekStart={weekStart.toISOString().slice(0, 10)}
                  current={current && internshipCheckInSummary(current)} canSubmit={canSubmit} internView suggestedSummary={suggestedSummary} suggestedBlockers={suggestedBlockers} /></div>
              )}
              {showCompletion && (
                <section className="space-y-2 rounded-lg border p-3 text-sm">
                  <h3 className="font-semibold">Completion and certificate</h3>
                  <p className="text-muted-foreground">{completionMessage}</p>
                  {record.certificate?.status === "active" && <Button asChild size="sm">
                    <Link href={`/certificates/${record.certificate.code}`}><Award className="mr-2 h-4 w-4" /> View certificate</Link>
                  </Button>}
                </section>
              )}
              <div className="flex flex-wrap gap-2">
                {record.applicationId && <Button asChild variant="outline"><Link href="/member/applications"><FileText className="mr-2 h-4 w-4" /> My applications</Link></Button>}
                {record.department && member.active && (status === "active" || status === "upcoming") && (
                  <Button asChild variant="outline"><Link href="/member/chat"><MessageSquare className="mr-2 h-4 w-4" /> Open member chat</Link></Button>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
      <section aria-labelledby="internship-updates" className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
        <h2 id="internship-updates" className="text-lg font-semibold">Internship updates</h2>
        <p className="text-sm text-muted-foreground">
          Reminder times are in IST. On working days, we check for a clock-in at {reminderTimes.clockIn} and a daily log at {reminderTimes.dailyReport}.
          If you clocked in, we check for a clock-out at {reminderTimes.clockOut}. Weekly check-ins are due before Monday starts. Overdue check-ins can be submitted on Monday.
        </p>
        {updates.length > 0 && <ul className="divide-y">
          {updates.map((update) => (
            <li key={update.id}>
              <Link className="flex min-h-11 items-center gap-3 py-2 text-sm text-primary hover:underline" href={update.link?.startsWith("/member/") ? update.link : "/member/notifications"}>
                <span className={update.read ? "" : "font-semibold"}>{update.title}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>}
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline" className="min-h-11"><Link href="/member/notifications">All notifications</Link></Button>
          <PushSubscription />
        </div>
      </section>
    </div>
  )
}
