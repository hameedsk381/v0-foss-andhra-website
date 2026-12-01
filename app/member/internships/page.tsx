import Link from "next/link"
import { redirect } from "next/navigation"
import { Award, FileText, MessageSquare } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatLongDate } from "@/lib/internship-offer"
import { ACTIVITY_PAGE_SIZE, INTERNSHIP_STATUS_LABELS, internshipActivitySummary, internshipActivityWindow, internshipCheckInSummary, internshipStatus, internshipToday, internshipWeekStart } from "@/lib/internships"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"
import { InternshipChecklist } from "./checklist"
import { InternshipCheckIns } from "./check-ins"
import { InternshipActivityLog } from "./activity-log"

export const dynamic = "force-dynamic"

export default async function MemberInternshipsPage() {
  const member = await getCurrentMember()
  if (!member) redirect("/login?callbackUrl=/member/internships")

  const email = member.email.trim().toLowerCase()
  const [records, mentorProfile] = await Promise.all([
    prisma.internship.findMany({
      where: { email },
      orderBy: [{ startDate: "desc" }, { id: "asc" }],
      include: {
        application: { select: { status: true } },
        mentor: { select: { name: true, headline: true, status: true } },
        certificate: { select: { code: true, status: true } },
        checkIns: { orderBy: { weekStart: "desc" }, take: 16 },
        activities: { orderBy: { activityDate: "desc" }, take: ACTIVITY_PAGE_SIZE },
      },
    }),
    prisma.mentorProfile.findFirst({ where: { email: { equals: email, mode: "insensitive" }, status: "approved" }, select: { id: true } }),
  ])
  const today = internshipToday()
  const weekStart = internshipWeekStart(today)

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">My Internships</h1>
          <p className="text-sm text-muted-foreground">Complete onboarding, log your daily work, and submit a weekly check-in.</p>
        </div>
        {mentorProfile && <Button asChild variant="outline"><Link href="/member/internships/mentor">Open mentor workspace</Link></Button>}
      </header>
      {records.length === 0 && (
        <Card>
          <CardContent className="space-y-3 p-6">
            <h2 className="font-semibold">No accepted internships yet</h2>
            <p className="text-sm text-muted-foreground">Accepted offers appear here when your member account uses the email address you applied with.</p>
            <Button asChild variant="outline"><Link href="/member/applications">View my applications</Link></Button>
          </CardContent>
        </Card>
      )}
      {records.map((record) => {
        const status = internshipStatus(record, today)
        const activityWindow = internshipActivityWindow(record, today)
        const current = record.checkIns.find((entry) => entry.weekStart.getTime() === weekStart.getTime())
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
          <Card key={record.id}>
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
              <dl className="grid gap-3 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Starts</dt><dd>{formatLongDate(record.startDate)}</dd></div>
                <div><dt className="text-muted-foreground">Ends</dt><dd>{record.endDate ? formatLongDate(record.endDate) : "To be confirmed"}</dd></div>
              </dl>
              <div className="rounded-lg border p-3 text-sm">
                <p className="font-semibold">Mentor</p>
                <p className="text-muted-foreground">{record.mentor ? `${record.mentor.name} · ${record.mentor.headline}` : "A mentor hasn’t been assigned yet."}</p>
              </div>
              {status !== "cancelled" && status !== "completed" && (
                <InternshipChecklist id={record.id} progress={{
                  reviewedOffer: record.reviewedOffer,
                  reviewedDates: record.reviewedDates,
                  reviewedOffice: record.reviewedOffice,
                }} />
              )}
              {(activityWindow || record.activities.length > 0) && (
                <InternshipActivityLog id={record.id} weekStart={weekStart.toISOString().slice(0, 10)}
                  entries={record.activities.map(internshipActivitySummary)}
                  editable={activityWindow ? {
                    first: activityWindow.firstDate.toISOString().slice(0, 10),
                    last: activityWindow.lastDate.toISOString().slice(0, 10),
                  } : undefined} />
              )}
              {(canSubmit || !!record.checkIns.length) && (
                <InternshipCheckIns id={record.id} entries={record.checkIns.map(internshipCheckInSummary)}
                  week={formatLongDate(weekStart)} weekStart={weekStart.toISOString().slice(0, 10)}
                  current={current && internshipCheckInSummary(current)} canSubmit={canSubmit} />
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
    </div>
  )
}
