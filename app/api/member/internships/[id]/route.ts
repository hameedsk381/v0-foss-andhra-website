import { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { internshipActivityWindow, internshipToday, internshipWeekStart } from "@/lib/internships"
import { logError } from "@/lib/logger"
import { notifyInternshipPerson } from "@/lib/internship-notify"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("activity"),
    date: z.iso.date(),
    minutes: z.number().int().min(1).max(1440),
    workDone: z.string().trim().min(1).max(2000),
    outcome: z.string().trim().min(1).max(2000),
    taskId: z.string().max(100).optional(),
    evidenceUrl: z.url({ protocol: /^https?$/ }).max(500).or(z.literal("")).optional(),
  }),
  z.object({
    action: z.literal("check-in"),
    weekStart: z.iso.date(),
    workDone: z.string().trim().min(1).max(2000),
    nextSteps: z.string().trim().min(1).max(2000),
    blockers: z.string().trim().max(2000),
  }),
  z.object({ action: z.literal("feedback"), checkInId: z.string().min(1).max(100), feedback: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("recommend"), recommended: z.boolean() }),
])

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const member = await getCurrentMember()
    if (!member) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 })
    const parsed = schema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Check the required fields, date, time, and any evidence link." }, { status: 400 })
    const data = parsed.data
    const email = member.email.trim().toLowerCase()
    const today = internshipToday()
    const weekStart = internshipWeekStart(today)

    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.internship.findFirst({
        where: {
          id: params.id,
          ...(data.action === "check-in" || data.action === "activity" ? { email } : {
            NOT: { email },
            mentor: { email: { equals: email, mode: "insensitive" }, status: "approved" },
          }),
        },
        include: { application: { select: { status: true } }, mentor: { select: { name: true, email: true, status: true } } },
      })
      if (!record) return { status: 404, error: "Internship not found" }
      if (record.cancelledAt || record.application?.status === "rejected" || record.completedAt || record.startDate > today) {
        return { status: 409, error: "This internship is closed to updates" }
      }

      if (data.action === "activity") {
        const activityDate = new Date(`${data.date}T00:00:00.000Z`)
        const window = internshipActivityWindow(record, today)
        if (!window || activityDate < window.firstDate || activityDate > window.lastDate) {
          return { status: 409, error: "Choose a date in the current week that falls within your internship." }
        }
        if (data.taskId && !await tx.internshipTask.findFirst({ where: { id: data.taskId, internshipId: record.id }, select: { id: true } })) {
          return { status: 400, error: "Choose a task from this internship." }
        }
        const fields = {
          workDone: data.workDone, outcome: data.outcome,
          minutes: data.minutes, evidenceUrl: data.evidenceUrl || null,
          ...(data.taskId !== undefined ? { taskId: data.taskId || null } : {}),
        }
        const where = { internshipId_activityDate: { internshipId: record.id, activityDate } }
        const mentorEmail = record.mentor?.status === "approved" ? record.mentor.email : null
        const existing = mentorEmail ? await tx.internshipActivity.findUnique({ where, select: { id: true } }) : null
        await tx.internshipActivity.upsert({
          where,
          create: { internshipId: record.id, activityDate, ...fields },
          update: fields,
        })
        return { mentorEmail: existing ? null : mentorEmail }
      }

      if (data.action === "check-in") {
        if (data.weekStart !== weekStart.toISOString().slice(0, 10)) {
          return { status: 409, error: "A new check-in week has started. Reload before submitting." }
        }
        if (record.endDate && weekStart > record.endDate) return { status: 409, error: "The final check-in week has ended" }
        const where = { internshipId_weekStart: { internshipId: record.id, weekStart } }
        const existing = await tx.internshipCheckIn.findUnique({ where, select: { feedbackAt: true } })
        if (existing?.feedbackAt) return { status: 409, error: "Your mentor has reviewed this check-in" }
        const fields = { workDone: data.workDone, nextSteps: data.nextSteps, blockers: data.blockers || null }
        await tx.internshipCheckIn.upsert({ where, create: { internshipId: record.id, weekStart, ...fields }, update: fields })
        return { mentorEmail: !existing && record.mentor?.status === "approved" ? record.mentor.email : null }
      }
      if (data.action === "feedback") {
        const feedback = await tx.internshipCheckIn.updateMany({
          where: { id: data.checkInId, internshipId: record.id },
          data: { feedback: data.feedback, feedbackBy: record.mentor?.name ?? member.name, feedbackAt: new Date() },
        })
        return feedback.count ? { internEmail: record.email } : { status: 404, error: "Check-in not found" }
      }

      await tx.internship.update({
        where: { id: record.id },
        data: { recommendedAt: data.recommended ? record.recommendedAt ?? new Date() : null },
      })
      return { internEmail: data.recommended && !record.recommendedAt ? record.email : null }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status })
    if (result.mentorEmail) {
      const daily = data.action === "activity"
      await notifyInternshipPerson(result.mentorEmail, {
        type: daily ? "internship_activity" : "internship_check_in",
        title: daily ? "New internship activity report" : "New weekly internship check-in",
        message: `${member.name} submitted a ${daily ? "daily activity report" : "weekly check-in"}. Review it in Mentor Workspace.`,
        link: `/member/internships/mentor?${new URLSearchParams({ focus: `${daily ? "activity" : "reports"}-${params.id}` })}`,
      })
    }
    if (result.internEmail) {
      const feedback = data.action === "feedback"
      await notifyInternshipPerson(result.internEmail, {
        type: feedback ? "internship_feedback" : "internship_recommended",
        title: feedback ? "Your mentor left feedback" : "Your mentor recommended completion",
        message: feedback ? "Open My Internships to read your mentor’s feedback." : "Admin approval is the next step. You can follow the status in My Internships.",
        link: `/member/internships?${new URLSearchParams({ focus: `${feedback ? "reports" : "placement"}-${params.id}` })}`,
      })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
      return NextResponse.json({ error: "The internship changed. Refresh and try again." }, { status: 409 })
    }
    logError(error as Error, { context: "internship_member_update", internshipId: params.id })
    return NextResponse.json({ error: "Could not save your update" }, { status: 500 })
  }
}
