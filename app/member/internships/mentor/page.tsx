import Link from "next/link"
import { redirect } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatLongDate } from "@/lib/internship-offer"
import { INTERNSHIP_STATUS_LABELS, internshipCheckInSummary, internshipStatus, internshipToday } from "@/lib/internships"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"
import { InternshipCheckIns } from "../check-ins"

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
      checkIns: { orderBy: { weekStart: "desc" }, take: 16 },
    },
  })
  const today = internshipToday()

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Mentor workspace</h1>
          <p className="text-sm text-muted-foreground">Review your assigned interns’ check-ins and recommend completion.</p>
        </div>
        <Button asChild variant="outline"><Link href="/member/internships">My Internships</Link></Button>
      </header>
      {records.length === 0 && <Card><CardContent className="p-5 text-sm text-muted-foreground">No interns assigned yet.</CardContent></Card>}
      {records.map((record) => {
        const status = internshipStatus(record, today)
        return (
          <Card key={record.id}>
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
            <CardContent>
              <InternshipCheckIns id={record.id} entries={record.checkIns.map(internshipCheckInSummary)}
                canReview={status === "active" || status === "ended"} recommended={!!record.recommendedAt} />
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
