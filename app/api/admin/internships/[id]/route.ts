import { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdminSession } from "@/lib/auth/admin"
import { syncInternshipChat } from "@/lib/chat"
import { defaultTitleFor } from "@/lib/certificates"
import { newCertificateCode } from "@/lib/certificate-code"
import { internshipStatus, internshipToday } from "@/lib/internships"
import { logError } from "@/lib/logger"
import { notifyInternshipPerson } from "@/lib/internship-notify"
import { prisma } from "@/lib/prisma"

const patch = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mentor"), mentorId: z.string().trim().min(1).max(100).nullable() }),
  z.object({ action: z.literal("transfer"), department: z.string().trim().min(1).max(80) }),
  z.object({ action: z.literal("complete") }),
])

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { session, authError } = await requireAdminSession(["admin", "internship_manager"])
  if (authError) return authError
  const user = session?.user as { id?: string; role?: string } | undefined
  const adminId = user?.id
  if (!adminId) return NextResponse.json({ error: "Admin session required" }, { status: 401 })
  const parsed = patch.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid mentor or department" }, { status: 400 })
  const data = parsed.data
  if (data.action === "complete" && user?.role?.toLowerCase() !== "admin") {
    return NextResponse.json({ error: "An admin must approve completion" }, { status: 403 })
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.internship.findUnique({
        where: { id: params.id },
        include: { application: { select: { status: true } }, mentor: { select: { status: true } } },
      })
      if (!record) return { status: 404, error: "Internship not found" }
      const today = internshipToday()
      const status = internshipStatus(record, today)
      if (data.action === "complete") {
        if (record.completedAt) return {}
        if (status === "cancelled" || status === "upcoming" || (record.endDate && record.endDate > today)) {
          return { status: 409, error: "Approve completion on or after the scheduled end date" }
        }
        if (!record.recommendedAt || record.mentor?.status !== "approved") {
          return { status: 409, error: "The assigned mentor must recommend completion first" }
        }
        const certificate = await tx.certificate.create({
          data: {
            code: newCertificateCode(), type: "internship", title: defaultTitleFor("internship"),
            name: record.name, email: record.email, program: record.title,
            startDate: record.startDate, endDate: record.endDate ?? today, issuedById: adminId,
          },
          select: { id: true },
        })
        await tx.internship.update({
          where: { id: record.id },
          data: { completedAt: new Date(), certificateId: certificate.id, ...(record.endDate ? {} : { endDate: today }) },
        })
        return { internEmail: record.email, completed: true }
      }
      if (status === "completed" || status === "cancelled" || (status === "ended" && data.action === "transfer")) {
        return { status: 409, error: "This internship can no longer be updated" }
      }

      if (data.action === "mentor") {
        const mentor = data.mentorId ? await tx.mentorProfile.findFirst({
          where: { id: data.mentorId, status: "approved", NOT: { email: { equals: record.email, mode: "insensitive" } } },
          select: { id: true, name: true, email: true },
        }) : null
        if (data.mentorId && !mentor) return { status: 400, error: "Choose an approved mentor" }
        if ((record.mentorId ?? null) === data.mentorId) return {}
        await tx.internship.update({
          where: { id: record.id }, data: { mentorId: data.mentorId, recommendedAt: null },
        })
        return { internEmail: record.email, mentorEmail: mentor?.email, mentorName: mentor?.name }
      }

      if (record.department?.toLowerCase() === data.department.toLowerCase()) return {}
      const destination = await tx.careerOpening.findFirst({
        where: { type: "internship", department: { equals: data.department, mode: "insensitive" } },
        select: { department: true },
        orderBy: { id: "asc" },
      })
      const department = destination?.department?.trim()
      if (!department) return { status: 400, error: "Choose a department configured on an internship opening" }

      await tx.internship.update({ where: { id: record.id }, data: { department, recommendedAt: null } })
      await tx.internshipTransfer.create({
        data: { internshipId: record.id, fromDepartment: record.department, toDepartment: department, changedById: adminId },
      })
      const member = await tx.member.findFirst({
        where: { email: { equals: record.email, mode: "insensitive" } }, select: { id: true },
      })
      if (member) await syncInternshipChat(tx, member.id, record.email)
      return { internEmail: record.email, department }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status })
    await Promise.all([
      result.internEmail && notifyInternshipPerson(result.internEmail, {
        type: result.completed ? "internship_completed" : result.department ? "internship_transfer" : "internship_mentor",
        title: result.completed ? "Your internship certificate is ready" : result.department ? "Your internship department changed" : "Your internship mentor assignment changed",
        message: result.completed ? "View your certificate in My Internships." : result.department
          ? `Your current department is ${result.department}. Open My Internships for details.`
          : result.mentorName ? `${result.mentorName} is your assigned mentor. Open My Internships for details.`
          : "Open My Internships to see your current mentor assignment.",
        link: `/member/internships?${new URLSearchParams({ focus: `placement-${params.id}` })}`,
      }),
      result.mentorEmail && notifyInternshipPerson(result.mentorEmail, {
        type: "internship_mentor_assignment",
        title: "An intern has been assigned to you",
        message: "Open Mentor Workspace to see the assignment and review activity.",
        link: `/member/internships/mentor?${new URLSearchParams({ focus: `placement-${params.id}` })}`,
      }),
    ])
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
      return NextResponse.json({ error: "The internship changed. Refresh and try again." }, { status: 409 })
    }
    logError(error as Error, { context: "internship_update", internshipId: params.id })
    return NextResponse.json({ error: "Could not update the internship" }, { status: 500 })
  }
}
