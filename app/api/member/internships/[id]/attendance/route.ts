import { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentMember } from "@/lib/member/session"
import { internshipStatus, internshipToday } from "@/lib/internships"
import { notifyInternshipPerson } from "@/lib/internship-notify"
import { prisma } from "@/lib/prisma"

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("clock_in") }),
  z.object({ action: z.literal("clock_out") }),
  z.object({ action: z.literal("request"), date: z.iso.date(), start: time, end: time, reason: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal("review"), date: z.iso.date(), decision: z.enum(["approved", "declined"]), note: z.string().trim().min(1).max(1000) }),
])

const failure = (error: string, status = 409) => NextResponse.json({ error }, { status })

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const member = await getCurrentMember()
  if (!member) return failure("Sign in to record or review attendance.", 401)
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return failure("Check the date, times and required note.", 400)
  const data = parsed.data
  const email = member.email.trim().toLowerCase()
  const now = new Date()
  const today = internshipToday(now)
  const date = "date" in data ? new Date(data.date) : today

  try {
    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.internship.findFirst({
        where: { id: params.id, ...(data.action === "review" ? {
          NOT: { email }, mentor: { email: { equals: email, mode: "insensitive" }, status: "approved" },
        } : { email }) },
        include: { application: { select: { status: true } }, mentor: { select: { status: true, email: true } } },
      })
      if (!record) return { message: "Internship not found.", status: 404 }
      const status = internshipStatus(record, today)
      const isClock = data.action === "clock_in" || data.action === "clock_out"
      if (status !== "active" && (isClock || status !== "ended")) return { message: "This internship is closed to this attendance action." }
      if (date < record.startDate || date > today || (record.endDate && date > record.endDate)) {
        return { message: "Choose an attendance date within your internship.", status: 400 }
      }
      const key = { internshipId: record.id, date }
      const where = { internshipId_date: key }
      const entry = await tx.internshipAttendance.findUnique({ where })

      if (data.action === "clock_in") {
        if (entry?.clockIn) return null
        if (entry?.correction === "pending") return { message: "There is a pending correction for today." }
        await tx.internshipAttendance.upsert({ where, create: { ...key, clockIn: now }, update: { clockIn: now } })
      }
      if (data.action === "clock_out") {
        if (!entry?.clockIn) return { message: "Clock in first, or request a correction for a missed clock-in." }
        if (entry.clockOut) return null
        if (entry.correction === "pending") return { message: "There is a pending correction for today." }
        await tx.internshipAttendance.update({ where, data: { clockOut: now } })
      }
      if (data.action === "request") {
        if (record.mentor?.status !== "approved") return { message: "An assigned mentor is needed to review corrections." }
        if (entry?.correction === "pending") return { message: "Your mentor already has a correction request for this date." }
        const requestedIn = new Date(`${data.date}T${data.start}:00+05:30`)
        const requestedOut = new Date(`${data.date}T${data.end}:00+05:30`)
        if (requestedOut <= requestedIn || requestedOut > now) {
          return { message: "Enter a finish time after the start time and no later than now.", status: 400 }
        }
        const values = { requestedIn, requestedOut, reason: data.reason, correction: "pending", reviewNote: null, reviewedAt: null }
        const saved = await tx.internshipAttendance.upsert({ where, create: { ...key, ...values }, update: values })
        return { recipient: record.mentor.email, correctionId: saved.id }
      }
      if (data.action === "review") {
        if (entry?.correction !== "pending" || !entry.requestedIn || !entry.requestedOut) {
          return { message: "This request is no longer pending." }
        }
        await tx.internshipAttendance.update({ where, data: {
          correction: data.decision, reviewNote: data.note, reviewedAt: now,
          ...(data.decision === "approved" ? { clockIn: entry.requestedIn, clockOut: entry.requestedOut } : {}),
        } })
        return { recipient: record.email, correctionId: entry.id }
      }
      return null
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    if (result && "message" in result && result.message) return failure(result.message, result.status)
    if (result?.recipient && result.correctionId) {
      const requested = data.action === "request"
      const workspace = requested ? "/member/internships/mentor" : "/member/internships"
      await notifyInternshipPerson(result.recipient, {
        type: "internship_attendance",
        title: requested ? "Attendance correction needs review" : "Attendance correction reviewed",
        message: requested ? "An intern has requested a correction to their attendance." : "Open your attendance record to see the decision.",
        link: `${workspace}?focus=correction-${encodeURIComponent(result.correctionId)}`,
      })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
      return failure("Attendance changed. Refresh and try again.")
    }
    console.error("Internship attendance update failed", error instanceof Error ? error.name : "Unknown error")
    return failure("Could not save attendance. Please try again.", 500)
  }
}
