import { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { internshipActivityWindow, internshipToday, internshipWeekStart } from "@/lib/internships"
import { logError } from "@/lib/logger"
import { internshipLateCheckInWeek, placementOverlapsWeek } from "@/lib/internship-reminder-policy"
import { notifyInternshipPerson } from "@/lib/internship-notify"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"

const activityRow = z.object({
    date: z.iso.date(),
    minutes: z.number().int().min(1).max(1440),
    workDone: z.string().trim().min(1).max(2000),
    outcome: z.string().trim().min(1).max(2000),
    taskId: z.string().max(100).optional(),
    evidenceUrl: z.url({ protocol: /^https?$/ }).max(500).or(z.literal("")).optional(),
})

const schema = z.discriminatedUnion("action", [
  activityRow.extend({ action: z.literal("activity") }),
  z.object({ action: z.literal("activity_week"), rows: z.array(activityRow).min(1).max(7) })
    .refine(({ rows }) => new Set(rows.map(({ date }) => date)).size === rows.length, { message: "Each date must appear once." }),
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
    if (!parsed.success) return NextResponse.json({
      error: "Check the required fields, date, time, and any evidence link.",
      fields: Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join("."), issue.message])),
    }, { status: 400 })
    const data = parsed.data
    const email = member.email.trim().toLowerCase()
    const today = internshipToday()
    const weekStart = internshipWeekStart(today)

    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.internship.findFirst({
        where: {
          id: params.id,
          ...(data.action === "check-in" || data.action === "activity" || data.action === "activity_week" ? { email } : {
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

      if (data.action === "activity" || data.action === "activity_week") {
        const rows = data.action === "activity" ? [data] : data.rows
        const window = internshipActivityWindow(record, today)
        const dates = rows.map((row) => new Date(row.date))
        if (!window || dates.some((date) => date < window.firstDate || date > window.lastDate)) {
          return { status: 409, error: "Choose a date in the current week that falls within your internship." }
        }
        for (const [index, row] of rows.entries()) {
          if (row.taskId && !await tx.internshipTask.findFirst({ where: { id: row.taskId, internshipId: record.id }, select: { id: true } })) {
            return { status: 400, error: "Choose a task from this internship.", fields: { [`rows.${index}.taskId`]: "Choose a task from this internship." } }
          }
        }
        const mentorEmail = record.mentor?.status === "approved" ? record.mentor.email : null
        let added = false
        for (const [index, row] of rows.entries()) {
          const activityDate = dates[index]
          const fields = {
            workDone: row.workDone, outcome: row.outcome,
            minutes: row.minutes, evidenceUrl: row.evidenceUrl || null,
            ...(row.taskId !== undefined ? { taskId: row.taskId || null } : {}),
          }
          const where = { internshipId_activityDate: { internshipId: record.id, activityDate } }
          if (mentorEmail && !await tx.internshipActivity.findUnique({ where, select: { id: true } })) added = true
          await tx.internshipActivity.upsert({ where, create: { internshipId: record.id, activityDate, ...fields }, update: fields })
        }
        return { mentorEmail: added ? mentorEmail : null }
      }

      if (data.action === "check-in") {
        const lateWeek = internshipLateCheckInWeek(today)
        const submittedWeek = data.weekStart === weekStart.toISOString().slice(0, 10) ? weekStart
          : data.weekStart === lateWeek?.toISOString().slice(0, 10) ? lateWeek : null
        if (!submittedWeek) return { status: 409, error: "This check-in week is closed. Reload before submitting." }
        if (!placementOverlapsWeek(record, submittedWeek)) return { status: 409, error: "This check-in week is outside your internship." }
        const where = { internshipId_weekStart: { internshipId: record.id, weekStart: submittedWeek } }
        const existing = await tx.internshipCheckIn.findUnique({ where, select: { feedbackAt: true } })
        if (existing?.feedbackAt) return { status: 409, error: "Your mentor has reviewed this check-in" }
        const fields = { workDone: data.workDone, nextSteps: data.nextSteps, blockers: data.blockers || null }
        const checkIn = await tx.internshipCheckIn.upsert({ where, create: { internshipId: record.id, weekStart: submittedWeek, ...fields }, update: fields })
        return { checkInId: checkIn.id, mentorEmail: !existing && record.mentor?.status === "approved" ? record.mentor.email : null }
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
    if (result.error) return NextResponse.json({ error: result.error, fields: result.fields }, { status: result.status })
    if (result.mentorEmail) {
      const daily = data.action === "activity" || data.action === "activity_week"
      const focus = daily ? `activity-${params.id}` : `check-in-${result.checkInId}`
      await notifyInternshipPerson(result.mentorEmail, {
        type: daily ? "internship_activity" : "internship_check_in",
        title: daily ? "New internship activity report" : "New weekly internship check-in",
        message: `${member.name} submitted a ${daily ? "daily activity report" : "weekly check-in"}. Review it in Mentor Workspace.`,
        link: `/member/internships/mentor?${new URLSearchParams({ focus })}`,
      })
    }
    if (result.internEmail) {
      const feedback = data.action === "feedback"
      const focus = feedback ? `check-in-${data.checkInId}` : `placement-${params.id}`
      await notifyInternshipPerson(result.internEmail, {
        type: feedback ? "internship_feedback" : "internship_recommended",
        title: feedback ? "Your mentor left feedback" : "Your mentor recommended completion",
        message: feedback ? "Open My Internships to read your mentor’s feedback." : "Admin approval is the next step. You can follow the status in My Internships.",
        link: `/member/internships?${new URLSearchParams({ focus })}`,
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
