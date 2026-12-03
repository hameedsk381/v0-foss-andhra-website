import type { Prisma } from "@prisma/client"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { canManageInternships } from "@/lib/auth/roles"
import { requireAdminSession } from "@/lib/auth/admin"
import { formatLongDate } from "@/lib/internship-offer"
import { ACTIVITY_PAGE_SIZE, INTERNSHIP_STATUS_LABELS, INTERNSHIP_TASKS, internshipActivitySummary, internshipCheckInSummary, internshipStatus, internshipToday, internshipWeekStart } from "@/lib/internships"
import { prisma } from "@/lib/prisma"
import { ManageInternship } from "./manage-internship"

export const dynamic = "force-dynamic"

const pageSize = 25

export default async function AdminInternshipsPage({
  searchParams,
}: {
  searchParams: { q?: string; department?: string; status?: string; mentor?: string; report?: string; page?: string }
}) {
  const { session, authError } = await requireAdminSession(["admin", "editor", "viewer", "internship_manager"])
  if (authError) redirect(authError.status === 401 ? "/admin/login" : "/admin")
  const role = (session?.user as { role?: string } | undefined)?.role?.toLowerCase()
  const canManage = canManageInternships(role)

  const q = typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : ""
  const department = typeof searchParams.department === "string" ? searchParams.department.trim().slice(0, 80) : ""
  const status = searchParams.status
  const mentor = typeof searchParams.mentor === "string" ? searchParams.mentor.trim().slice(0, 100) : ""
  const today = internshipToday()
  const weekStart = internshipWeekStart(today)
  const current: Prisma.InternshipWhereInput = {
    completedAt: null,
    cancelledAt: null,
    OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }],
  }
  const statusFilters: Record<string, Prisma.InternshipWhereInput> = {
    upcoming: { AND: [current, { startDate: { gt: today } }] },
    active: { AND: [current, { startDate: { lte: today }, OR: [{ endDate: null }, { endDate: { gte: today } }] }] },
    ended: { AND: [current, { startDate: { lte: today }, endDate: { lt: today } }] },
    cancelled: { completedAt: null, OR: [{ cancelledAt: { not: null } }, { application: { status: "rejected" } }] },
    completed: { completedAt: { not: null } },
    recommended: { AND: [current, { recommendedAt: { not: null }, mentor: { status: "approved" } }] },
  }
  const reportFilters: Record<string, { label: string; where: Prisma.InternshipWhereInput }> = {
    activity: { label: "No activity this week", where: { activities: { none: { activityDate: { gte: weekStart } } } } },
    "check-in": { label: "No check-in this week", where: { checkIns: { none: { weekStart } } } },
    attendance: { label: "Attendance exceptions", where: { attendance: { some: { OR: [
      { correction: "pending" }, { date: { gte: weekStart, lt: today }, clockIn: { not: null }, clockOut: null },
    ] } } } },
    blocked: { label: "Blocked tasks", where: { tasks: { some: { blocker: { not: null }, status: { not: "done" } } } } },
    review: { label: "Waiting for mentor review", where: { OR: [{ tasks: { some: { status: "in_review" } } }, { checkIns: { some: { feedbackAt: null } } }] } },
  }
  const report = typeof searchParams.report === "string" && Object.hasOwn(reportFilters, searchParams.report) ? searchParams.report : ""
  const statusFilter = typeof status === "string" && Object.hasOwn(statusFilters, status) ? status : ""
  const search = { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const }
  const where: Prisma.InternshipWhereInput = {
    AND: [
      ...(q ? [{ OR: [{ name: search }, { email: search }, { title: search }] }] : []),
      ...(department ? [{ department }] : []),
      ...(statusFilter ? [statusFilters[statusFilter]] : []),
      ...(mentor ? [{ mentorId: mentor === "unassigned" ? null : mentor }] : []),
      ...(report ? [statusFilters.active, reportFilters[report].where] : []),
    ],
  }
  const [count, departments, mentors, openingDepartments, cohort] = await Promise.all([
    prisma.internship.count({ where }),
    prisma.internship.findMany({
      where: { department: { not: null } }, distinct: ["department"], select: { department: true },
      orderBy: { department: "asc" },
    }),
    prisma.mentorProfile.findMany({
      where: { OR: [{ status: "approved" }, { Internships: { some: {} } }] },
      select: { id: true, name: true, headline: true, status: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    canManage ? prisma.careerOpening.findMany({
      where: { type: "internship", department: { not: null } },
      select: { department: true }, distinct: ["department"], orderBy: { department: "asc" },
    }) : [],
    Promise.all(Object.entries(reportFilters).map(async ([key, filter]) => ({
      key, label: filter.label, count: await prisma.internship.count({ where: { AND: [statusFilters.active, filter.where] } }),
    }))),
  ])
  const transferDepartments = Array.from(new Map(openingDepartments.flatMap(({ department }) => {
    const value = department?.trim()
    return value ? [[value.toLowerCase(), value] as const] : []
  })).values())
  const approvedMentors = mentors.filter((item) => item.status === "approved")
    .map(({ id, name, headline }) => ({ id, name, headline }))
  const lastPage = Math.max(1, Math.ceil(count / pageSize))
  const page = Math.max(1, Math.min(Number.parseInt(searchParams.page ?? "", 10) || 1, lastPage))
  const records = await prisma.internship.findMany({
    where,
    orderBy: [{ startDate: "desc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      application: { select: { status: true } },
      mentor: { select: { name: true, status: true } },
      certificate: { select: { code: true, status: true } },
      _count: { select: { checkIns: true } },
      checkIns: { orderBy: { weekStart: "desc" }, take: 5 },
      activities: { orderBy: { activityDate: "desc" }, take: ACTIVITY_PAGE_SIZE },
      transfers: { orderBy: [{ changedAt: "desc" }, { id: "desc" }], take: 5 },
    },
  })
  const pageHref = (next: number) => {
    const query = new URLSearchParams({ page: String(next) })
    if (q) query.set("q", q)
    if (department) query.set("department", department)
    if (statusFilter) query.set("status", statusFilter)
    if (mentor) query.set("mentor", mentor)
    if (report) query.set("report", report)
    return `/admin/internships?${query}`
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Internships</h1>
          <Button asChild variant="outline" className="mt-2 min-h-11"><Link href="/admin/internships/projects">Open project management</Link></Button>
          <p className="text-sm text-muted-foreground">Track onboarding, daily activity, and weekly reporting.</p>
        </div>
        {role !== "internship_manager" && <Button asChild variant="outline"><Link href="/admin/careers">Manage offers in Careers</Link></Button>}
      </header>
      <section aria-label="Active cohort reporting" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {cohort.map((item) => <Link key={item.key} href={`/admin/internships?report=${item.key}`} className="space-y-1 rounded-lg border bg-card p-3 text-sm hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="block text-xl font-semibold text-primary">{item.count}</span><span className="block">{item.label}</span>
        </Link>)}
      </section>
      <Card>
        <CardContent className="p-4">
          <form method="get" className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="roster-search">Find an intern</Label>
              <Input id="roster-search" name="q" defaultValue={q} maxLength={100} placeholder="Name, email or role" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="roster-department">Department</Label>
              <select id="roster-department" name="department" defaultValue={department} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">All departments</option>
                {departments.map(({ department }) => department && <option key={department}>{department}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="roster-status">Status</Label>
              <select id="roster-status" name="status" defaultValue={statusFilter} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">All statuses</option>
                {Object.entries(INTERNSHIP_STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                <option value="recommended">Completion recommended</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="roster-mentor">Mentor</Label>
              <select id="roster-mentor" name="mentor" defaultValue={mentor} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">All mentors</option>
                <option value="unassigned">Unassigned</option>
                {mentors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="roster-report">Reporting this week</Label>
              <select id="roster-report" name="report" defaultValue={report} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">All reporting statuses</option>
                {Object.entries(reportFilters).map(([value, filter]) => <option key={value} value={value}>{filter.label}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit">Apply filters</Button>
              {(q || department || statusFilter || mentor || report) && <Button asChild variant="ghost"><Link href="/admin/internships">Clear</Link></Button>}
            </div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0">
          <div className="border-b px-4 py-3">
            <h2 className="font-semibold">Roster</h2>
            <p className="text-sm text-muted-foreground">{count} {count === 1 ? "internship" : "internships"}</p>
          </div>
          {records.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">
              {q || department || statusFilter || mentor || report ? "No internships match these filters." : "Accepted internship offers will appear here."}
            </p>
          ) : (
            <ul className="divide-y">
              {records.map((record) => {
                const recordStatus = internshipStatus(record, today)
                const completed = INTERNSHIP_TASKS.filter((task) => record[task]).length
                const recommended = !!record.recommendedAt && record.mentor?.status === "approved" && recordStatus !== "cancelled" && recordStatus !== "completed"
                const activityDays = record.activities.filter((entry) => entry.activityDate >= weekStart).length
                const hasCheckIn = record.checkIns.some((entry) => entry.weekStart.getTime() === weekStart.getTime())
                return (
                  <li key={record.id} className="grid gap-3 px-4 py-4 text-sm lg:grid-cols-4">
                    <div className="min-w-0">
                      <p className="font-medium">{record.name}</p>
                      <p className="break-all text-muted-foreground">{record.email}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="break-words font-medium">{record.title}</p>
                      <p className="break-words text-muted-foreground">{record.department ?? "No department assigned"}</p>
                      <p className="break-words text-muted-foreground">{record.mentor ? `Mentor: ${record.mentor.name}` : "No mentor assigned"}</p>
                    </div>
                    <div className="text-muted-foreground">
                      <p>Starts {formatLongDate(record.startDate)}</p>
                      <p>{record.endDate ? `Ends ${formatLongDate(record.endDate)}` : "End date pending"}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-start">
                      <Badge variant={recordStatus === "active" ? "default" : "secondary"}>{INTERNSHIP_STATUS_LABELS[recordStatus]}</Badge>
                      {recommended && <Badge variant="outline">Completion recommended</Badge>}
                      <p className="text-muted-foreground">{completed} of {INTERNSHIP_TASKS.length} onboarding tasks complete</p>
                      <p className="text-muted-foreground">{record._count.checkIns} weekly {record._count.checkIns === 1 ? "check-in" : "check-ins"}</p>
                      {recordStatus === "active" && <p className="text-muted-foreground">
                        This week: {activityDays} {activityDays === 1 ? "day" : "days"} reported · {hasCheckIn ? "Check-in submitted" : "Check-in pending"}
                      </p>}
                      {record.certificate?.status === "active" && (
                        <Button asChild variant="link" size="sm" className="h-auto p-0"><Link href={`/certificates/${record.certificate.code}`}>View certificate</Link></Button>
                      )}
                      <ManageInternship id={record.id} name={record.name} department={record.department} mentorId={record.mentorId}
                        mentors={approvedMentors} departments={transferDepartments}
                        checkIns={record.checkIns.map(internshipCheckInSummary)}
                        activities={record.activities.map(internshipActivitySummary)} weekStart={weekStart.toISOString().slice(0, 10)}
                        transfers={record.transfers.map((item) => ({
                          id: item.id, fromDepartment: item.fromDepartment, toDepartment: item.toDepartment, date: formatLongDate(item.changedAt),
                        }))}
                        canEdit={canManage && recordStatus !== "completed" && recordStatus !== "cancelled"}
                        canTransfer={recordStatus === "active" || recordStatus === "upcoming"}
                        canComplete={role === "admin" && (recordStatus === "active" || recordStatus === "ended")}
                        readyToComplete={recommended && (!record.endDate || record.endDate <= today)} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {lastPage > 1 && (
            <nav aria-label="Roster pages" className="flex flex-wrap items-center gap-3 border-t p-4 text-sm">
              {page > 1 && <Button variant="outline" size="sm" asChild><Link href={pageHref(page - 1)}>Previous</Link></Button>}
              <span>Page {page} of {lastPage}</span>
              {page < lastPage && <Button variant="outline" size="sm" asChild><Link href={pageHref(page + 1)}>Next</Link></Button>}
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
