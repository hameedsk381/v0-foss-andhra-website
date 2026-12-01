import Link from "next/link"
import { redirect } from "next/navigation"
import { Briefcase, CalendarClock, FileText, MapPin } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { prisma } from "@/lib/prisma"
import { getCurrentMember } from "@/lib/member/session"
import { typeLabel } from "@/lib/careers"
import { formatDateTime, formatLongDate, officeLine } from "@/lib/internship-offer"
import { AcceptOffer } from "@/app/careers/offer/[token]/accept-button"

export const dynamic = "force-dynamic"

const STATUS: Record<string, { label: string; tone: "default" | "secondary" | "outline" | "destructive" }> = {
  new: { label: "Submitted", tone: "secondary" },
  reviewing: { label: "Under review", tone: "secondary" },
  shortlisted: { label: "Interview scheduled", tone: "default" },
  offered: { label: "Offer received", tone: "default" },
  accepted: { label: "Offer accepted", tone: "default" },
  hired: { label: "Joined", tone: "default" },
  rejected: { label: "Not selected", tone: "outline" },
}

const STEPS = ["Applied", "Interview", "Offer", "Accepted"]

function stepIndex(a: { status: string; interviewAt: Date | null; offerRef: string | null; offerAcceptedAt: Date | null }) {
  if (a.offerAcceptedAt || a.status === "accepted" || a.status === "hired") return 3
  if (a.offerRef) return 2
  if (a.interviewAt || a.status === "shortlisted") return 1
  return 0
}

export default async function MyApplicationsPage() {
  const member = await getCurrentMember()
  if (!member) redirect("/login")

  const applications = await prisma.careerApplication.findMany({
    where: { email: { equals: member.email.trim(), mode: "insensitive" } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      createdAt: true,
      interviewAt: true,
      interviewNote: true,
      offerRef: true,
      offerToken: true,
      startDate: true,
      endDate: true,
      offerAcceptedAt: true,
      CareerOpening: { select: { title: true, type: true, slug: true } },
    },
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My Applications</h1>
        <p className="text-sm text-muted-foreground">
          Track your internship and job applications, interviews and offer letters.
        </p>
      </div>

      {applications.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 p-8 text-center">
            <Briefcase className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">You haven&apos;t applied for anything yet.</p>
            <Link href="/careers">
              <Button>Browse openings</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        applications.map((a) => {
          const status = STATUS[a.status] ?? { label: a.status, tone: "secondary" as const }
          const step = a.status === "rejected" ? -1 : stepIndex(a)
          const title = a.CareerOpening?.title ?? "General application"
          const interviewUpcoming = a.interviewAt && a.interviewAt.getTime() > Date.now()
          return (
            <Card key={a.id}>
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{title}</h2>
                    <p className="text-xs text-muted-foreground">
                      {a.CareerOpening ? typeLabel(a.CareerOpening.type) + " · " : ""}Applied {formatLongDate(a.createdAt)}
                    </p>
                  </div>
                  <Badge variant={status.tone}>{status.label}</Badge>
                </div>

                {step >= 0 && (
                  <ol className="grid grid-cols-4 gap-2 text-center text-xs">
                    {STEPS.map((s, i) => (
                      <li key={s} className="space-y-1">
                        <div className={`h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
                        <span className={i <= step ? "font-medium text-foreground" : "text-muted-foreground"}>{s}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {a.interviewAt && !a.offerRef && a.status !== "rejected" && (
                  <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                    <p className="flex items-center gap-2 font-medium">
                      <CalendarClock className="h-4 w-4" />
                      {interviewUpcoming ? "Interview" : "Interview held"}: {formatDateTime(a.interviewAt)} (IST)
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-muted-foreground">
                      <MapPin className="h-4 w-4" /> {officeLine()}
                    </p>
                    {a.interviewNote && <p className="mt-2 whitespace-pre-wrap">{a.interviewNote}</p>}
                  </div>
                )}

                {a.offerRef && a.offerToken && a.startDate && a.status !== "rejected" && (
                  <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                    <p className="font-medium">
                      Offer {a.offerRef} · {formatLongDate(a.startDate)}
                      {a.endDate ? ` – ${formatLongDate(a.endDate)}` : ""}
                    </p>
                    <p className="text-muted-foreground">Reporting at {officeLine()}.</p>
                    <Link href={`/careers/offer/${a.offerToken}`} target="_blank">
                      <Button variant="outline" size="sm">
                        <FileText className="mr-2 h-4 w-4" /> View offer letter
                      </Button>
                    </Link>
                    <AcceptOffer token={a.offerToken} acceptedAt={a.offerAcceptedAt?.toISOString() ?? null} />
                    {a.offerAcceptedAt && (a.CareerOpening?.type === "internship" ||
                      (!a.CareerOpening && a.offerRef.startsWith("FOSSAP/INT/"))) && (
                      <Button asChild size="sm"><Link href="/member/internships">Open internship dashboard</Link></Button>
                    )}
                  </div>
                )}

                {a.status === "rejected" && (
                  <p className="text-sm text-muted-foreground">
                    We couldn&apos;t offer you a place this time. New openings are posted on{" "}
                    <Link href="/careers" className="text-primary underline">
                      Careers
                    </Link>
                    .
                  </p>
                )}
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
