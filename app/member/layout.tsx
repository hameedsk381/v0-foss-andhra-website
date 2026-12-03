import type React from "react"
import { redirect } from "next/navigation"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { MemberResponsiveSidebar } from "@/components/member/responsive-sidebar"
import { prisma } from "@/lib/prisma"
import { staffAccess } from "@/lib/hr"
import { internshipToday } from "@/lib/internships"

async function getMemberSession() {
  const session = await getServerSession(authOptions)
  return session
}

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getMemberSession()

  // Redirect to login if not authenticated
  if (!session) {
    redirect("/login")
  }

  // Redirect admins to admin panel
  if ((session.user as any).userType === "admin") {
    redirect("/admin")
  }

  // Revoke access for suspended members based on the authoritative DB status
  // (the JWT `status` is only captured at login and can go stale mid-session).
  const member = await prisma.member
    .findUnique({
      where: { id: (session.user as any).id },
      select: { status: true, email: true },
    })
    .catch(() => undefined)

  if (member?.status === "suspended") {
    redirect("/login")
  }

  const mentor = member?.email ? await prisma.mentorProfile.findFirst({
    where: { email: { equals: member.email.trim(), mode: "insensitive" }, status: "approved" },
    select: { id: true },
  }).catch(() => null) : null
  const staff = member ? await prisma.hrEmployee.findUnique({
    where: { memberId: session.user.id, ...staffAccess(internshipToday()) },
    select: { id: true },
  }) : null

  return (
    <div className="min-h-screen bg-background lg:flex">
      <a href="#member-content" className="sr-only z-50 rounded-lg bg-card p-3 text-primary focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to portal content</a>
      <div className="sticky top-0 z-30 lg:static lg:w-60 lg:shrink-0 print:hidden">
        <MemberResponsiveSidebar isMentor={!!mentor} isStaff={!!staff} />
      </div>
      <main id="member-content" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-14 lg:scroll-mt-0">
        <div className="mx-auto max-w-screen-2xl p-3 sm:px-5 lg:p-6">{children}</div>
      </main>
    </div>
  )
}
