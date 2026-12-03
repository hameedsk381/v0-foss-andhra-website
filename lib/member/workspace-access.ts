import { staffAccess } from "@/lib/hr"
import { internshipToday } from "@/lib/internships"
import { prisma } from "@/lib/prisma"
import type { MemberWorkspaces } from "./workspaces"

export const memberRecordEmail = (email: string) => ({ equals: email.trim(), mode: "insensitive" as const })

export async function getMemberWorkspaces(member: { id: string; email: string }): Promise<MemberWorkspaces> {
  const email = memberRecordEmail(member.email)
  const select = { id: true } as const
  const [application, internship, mentor, staff] = await Promise.all([
    prisma.careerApplication.findFirst({ where: { email }, select }),
    prisma.internship.findFirst({ where: { email }, select }),
    prisma.mentorProfile.findFirst({ where: { email, status: "approved" }, select }),
    prisma.hrEmployee.findUnique({ where: { memberId: member.id, ...staffAccess(internshipToday()) }, select }),
  ])
  return { hasApplications: !!application, hasInternship: !!internship, isMentor: !!mentor, isStaff: !!staff }
}
