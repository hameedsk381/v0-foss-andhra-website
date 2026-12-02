import Link from "next/link"
import { redirect } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatLongDate } from "@/lib/internship-offer"
import { ACTIVITY_PAGE_SIZE, INTERNSHIP_STATUS_LABELS, internshipActivitySummary, internshipCheckInSummary, internshipStatus, internshipToday, internshipWeekStart } from "@/lib/internships"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"
import { InternshipCheckIns } from "../check-ins"
import { InternshipActivityLog } from "../activity-log"
import { InstallWorkspace } from "../install-workspace"

export const dynamic = "force-dynamic"

export default async function InternshipMentorPage() {
  const member = await getCurrentMember()
  if (!member) redirect("/login")

  const mentor = { email: { equals: member.email.trim(), mode: "insensitive" as const }, status: "approved" }
  if (!(await prisma.mentorProfile.findFirst({ where: mentor, select: { id: true } }))) redirect("/member/internships")

  const records = await prisma.internship.findMany({
    where: { mentor, NOT: { email: member.email.trim().toLowerCase() } },
    orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { startDate: "desc" }, { id: "asc" }],
    include: {
      application: { select: { status: true } },
      _count: { select: { checkIns: { where: { feedbackAt: null } } } },
      checkIns: { orderBy: [{ feedbackAt: { sort: "asc", nulls: "first" } }, { weekStart: "desc" }], take: 16 },
      activities: { orderBy: { activityDate: "desc" }, take: ACTIVITY_PAGE_SIZE },
    },
  })
  const today = internshipToday()
  const weekStart = internshipWeekStart(today).toISOString().slice(0, 10)
  const pending = records.filter((record) => {
    const status = internshipStatus(record, today)
    return (status === "active" || status === "ended") && record._count.checkIns > 0
  })

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mentor workspace</h1>
          <p className="text-sm text-muted-foreground">Review daily activity and weekly check-ins from your assigned interns.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/member/internships">My Internships</Link></Button>
          <InstallWorkspace />
        </div>
      </header>
      <Card>
        <CardHeader><CardTitle>Waiting for review</CardTitle></CardHeader>
        <CardContent>
          {pending.length ? <ul className="divide-y">
            {pending.map((record) => <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span>{record.name} · {record._count.checkIns} {record._count.checkIns === 1 ? "check-in" : "check-ins"}</span>
              <Button asChild variant="outline" size="sm"><Link href={`#reports-${record.id}`}>Review reports</Link></Button>
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">No check-ins waiting for review.</p>}
        </CardContent>
      </Card>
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
              <div id={`activity-${record.id}`} className="scroll-mt-20"><InternshipActivityLog id={record.id} weekStart={weekStart} entries={record.activities.map(internshipActivitySummary)} /></div>
              <div id={`reports-${record.id}`} className="scroll-mt-20"><InternshipCheckIns id={record.id} entries={record.checkIns.map(internshipCheckInSummary)}
                canReview={status === "active" || status === "ended"} recommended={!!record.recommendedAt} /></div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
