"use server"

import { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getHrAdmin, hrDate, staffAccess, workdays } from "@/lib/hr"
import { internshipToday } from "@/lib/internships"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"

const id = z.string().min(1).max(100)
const optionalId = id.or(z.literal(""))
const title = z.string().trim().min(1).max(120)
const note = z.string().trim().min(1).max(2000)
const date = z.iso.date().transform((value) => new Date(value))
const planningDate = date.or(z.literal("").transform(() => null)).optional()
const phone = z.string().trim().regex(/^[0-9+(). -]{0,40}$/)
const attendanceStatus = z.enum(["present", "remote", "absent"])
const leaveDays = z.coerce.number().int().min(0).max(365)
const adminSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), email: z.email().transform((value) => value.toLowerCase()), name: title, department: title, title, startDate: date, annualLeaveDays: leaveDays, applicationId: optionalId }),
  z.object({ action: z.literal("edit"), employeeId: id, department: title, title, managerId: optionalId, annualLeaveDays: leaveDays, onboardingDueDate: planningDate, probationReviewDate: planningDate }),
  z.object({ action: z.literal("link"), employeeId: id }),
  z.object({ action: z.literal("task"), employeeId: id, title, phase: z.enum(["onboarding", "offboarding"]) }),
  z.object({ action: z.literal("complete"), employeeId: id, taskId: id }),
  z.object({ action: z.literal("decide"), employeeId: id, requestId: id, decision: z.enum(["approved", "declined"]), response: note, attendanceStatus }),
  z.object({ action: z.literal("record"), employeeId: id, date, attendanceStatus }),
  z.object({ action: z.literal("holiday"), date, title }),
  z.object({ action: z.literal("document"), employeeId: id, title, url: z.url({ protocol: /^https$/ }).max(1000) }),
  z.object({ action: z.literal("review"), employeeId: id, date, outcome: z.enum(["confirmed", "extended", "follow_up"]), notes: note }),
  z.object({ action: z.literal("offboard"), employeeId: id, endDate: date }),
])
const memberSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("contact"), phone }),
  z.object({ action: z.literal("complete"), taskId: id }),
  z.object({ action: z.literal("request"), kind: z.enum(["leave", "attendance_correction"]), startDate: date, endDate: date, reason: note }),
  z.object({ action: z.literal("withdraw"), requestId: id }),
])

type Tx = Prisma.TransactionClient
class HrError extends Error {}
const check = (condition: unknown, message: string) => {
  if (!condition) throw new HrError(message)
}

async function availableLeave(tx: Tx, employeeId: string, allowance: number, start: Date, end: Date) {
  const year = start.getUTCFullYear()
  const first = new Date(Date.UTC(year, 0, 1))
  const last = new Date(Date.UTC(year, 11, 31))
  const [holidays, approved] = await Promise.all([
    tx.hrHoliday.findMany({ where: { date: { gte: first, lte: last } } }),
    tx.hrRequest.findMany({ where: { employeeId, kind: "leave", status: "approved", startDate: { gte: first, lte: last } } }),
  ])
  const excluded = new Set(holidays.map((day) => hrDate(day.date)))
  const used = approved.reduce((sum, entry) => sum + workdays(entry.startDate, entry.endDate, excluded), 0)
  const requested = workdays(start, end, excluded)
  check(requested > 0, "Choose a period that includes a working day.")
  check(used + requested <= allowance, "This request exceeds the available annual leave.")
}

function result(error?: unknown) {
  if (!error) {
    revalidatePath("/admin/hr")
    revalidatePath("/member/hr")
    return { success: true, message: "Saved." }
  }
  if (error instanceof HrError) return { success: false, message: error.message }
  if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
    return { success: false, message: "A matching record exists or changed. Refresh and try again." }
  }
  console.error("HR operation failed", error instanceof Error ? error.name : "Unknown error")
  return { success: false, message: "Could not save this change. Please try again." }
}

export async function saveHrAdmin(form: FormData) {
  const admin = await getHrAdmin()
  if (!admin) return { success: false, message: "HR administrator access is required." }
  const parsed = adminSchema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { success: false, message: "Check the required fields and try again." }
  const data = parsed.data
  try {
    await prisma.$transaction(async (tx) => {
      if (data.action === "holiday") {
        const existing = await tx.hrHoliday.findUnique({ where: { date: data.date } })
        if (!existing && ![0, 6].includes(data.date.getUTCDay())) {
          const approved = await tx.hrRequest.count({ where: {
            kind: "leave", status: "approved", startDate: { lte: data.date }, endDate: { gte: data.date },
          } })
          check(!approved, "An approved leave period includes this date. Keep the holiday calendar consistent with approved balances.")
        }
        await tx.hrHoliday.upsert({ where: { date: data.date }, update: { title: data.title }, create: { date: data.date, title: data.title } })
        return
      }
      if (data.action === "create") {
        const application = data.applicationId ? await tx.careerApplication.findUnique({ where: { id: data.applicationId }, select: { id: true, email: true, status: true } }) : null
        check(!data.applicationId || application && ["accepted", "hired"].includes(application.status) && application.email.trim().toLowerCase() === data.email,
          "Use the email on the accepted recruitment record.")
        const employee = await tx.hrEmployee.create({ data: {
          email: data.email, name: data.name, department: data.department, title: data.title, startDate: data.startDate,
          annualLeaveDays: data.annualLeaveDays, applicationId: application?.id,
          tasks: { create: ["Confirm contact details", "Read workplace policies", "Complete role induction"].map((title) => ({ title, phase: "onboarding" })) },
        } })
        await tx.hrAudit.create({ data: { employeeId: employee.id, actor: admin.email ?? "HR administrator", action: "Created staff record" } })
        return
      }
      const employee = await tx.hrEmployee.findUnique({ where: { id: data.employeeId } })
      if (!employee) throw new HrError("Staff record not found.")
      const today = internshipToday()
      let action: string = data.action
      if (data.action === "link") {
        check(!employee.memberId, "A member account is already linked.")
        const account = await tx.member.findUnique({ where: { email: employee.email }, select: { id: true, emailVerified: true, status: true } })
        if (!account?.emailVerified || account.status === "suspended") throw new HrError("A verified member account with this email is required.")
        await tx.hrEmployee.update({ where: { id: employee.id }, data: { memberId: account.id } })
      }
      if (data.action === "edit") {
        let managerId: string | null = data.managerId || null
        const visited = new Set([employee.id])
        while (managerId) {
          check(!visited.has(managerId), "Choose a manager outside this employee’s reporting line.")
          visited.add(managerId)
          const manager = await tx.hrEmployee.findUnique({ where: { id: managerId }, select: { managerId: true } })
          if (!manager) throw new HrError("Manager not found.")
          managerId = manager.managerId
        }
        for (const date of [data.onboardingDueDate, data.probationReviewDate]) {
          check(!date || (date >= employee.startDate && (!employee.endDate || date <= employee.endDate)), "Choose planning dates within employment.")
        }
        await tx.hrEmployee.update({ where: { id: employee.id }, data: {
          title: data.title, department: data.department, managerId: data.managerId || null, annualLeaveDays: data.annualLeaveDays,
          onboardingDueDate: data.onboardingDueDate, probationReviewDate: data.probationReviewDate,
        } })
      }
      if (data.action === "task") await tx.hrChecklist.create({ data: { employeeId: employee.id, title: data.title, phase: data.phase } })
      if (data.action === "complete") {
        const task = await tx.hrChecklist.updateMany({ where: { id: data.taskId, employeeId: employee.id, done: false }, data: { done: true } })
        check(task.count, "This checklist item has already been completed.")
      }
      if (data.action === "record") {
        check(data.date >= employee.startDate && data.date <= today && (!employee.endDate || data.date <= employee.endDate), "Record attendance for an employment date on or before today.")
        await tx.hrAttendance.upsert({ where: { employeeId_date: { employeeId: employee.id, date: data.date } }, update: { status: data.attendanceStatus }, create: { employeeId: employee.id, date: data.date, status: data.attendanceStatus } })
      }
      if (data.action === "document") await tx.hrDocument.create({ data: { employeeId: employee.id, title: data.title, url: data.url } })
      if (data.action === "review") {
        check(data.date >= employee.startDate && data.date <= today && (!employee.endDate || data.date <= employee.endDate), "Choose a review date within employment on or before today.")
        await tx.hrReview.create({ data: { employeeId: employee.id, date: data.date, outcome: data.outcome, notes: data.notes } })
        if (employee.probationReviewDate && data.date >= employee.probationReviewDate) {
          await tx.hrEmployee.update({ where: { id: employee.id }, data: { probationReviewDate: null } })
        }
      }
      if (data.action === "offboard") {
        check(!employee.endDate && data.endDate >= employee.startDate, "Choose a valid end date for an employee who has not already been offboarded.")
        const futureRecords = await tx.hrRequest.count({ where: { employeeId: employee.id, endDate: { gt: data.endDate }, status: "approved" } })
        const futureAttendance = await tx.hrAttendance.count({ where: { employeeId: employee.id, date: { gt: data.endDate } } })
        check(!futureRecords && !futureAttendance, "Resolve approved leave or attendance after the proposed end date first.")
        await tx.hrEmployee.update({ where: { id: employee.id }, data: { endDate: data.endDate, tasks: { create: ["Return organization equipment", "Hand over responsibilities", "Confirm access removal"].map((title) => ({ title, phase: "offboarding" })) } } })
        await tx.hrRequest.updateMany({ where: { employeeId: employee.id, endDate: { gt: data.endDate }, status: "pending" }, data: { status: "declined", response: "The requested period extends beyond employment." } })
      }
      if (data.action === "decide") {
        const request = await tx.hrRequest.findFirst({ where: { id: data.requestId, employeeId: employee.id, status: "pending" } })
        if (!request) throw new HrError("This request is no longer pending.")
        if (data.decision === "approved") {
          check(!employee.endDate || request.endDate <= employee.endDate, "The request extends beyond employment.")
          if (request.kind === "leave") await availableLeave(tx, employee.id, employee.annualLeaveDays, request.startDate, request.endDate)
          else await tx.hrAttendance.upsert({
            where: { employeeId_date: { employeeId: employee.id, date: request.startDate } },
            update: { status: data.attendanceStatus }, create: { employeeId: employee.id, date: request.startDate, status: data.attendanceStatus },
          })
        }
        await tx.hrRequest.update({ where: { id: request.id }, data: { status: data.decision, response: data.response } })
        action = `${data.decision} ${request.kind}`
      }
      await tx.hrAudit.create({ data: { employeeId: employee.id, actor: admin.email ?? "HR administrator", action } })
      if (["decide", "task", "document", "review", "offboard"].includes(data.action)) {
        if (employee.memberId) await tx.notification.create({ data: {
          userId: employee.memberId, type: "hr_update", title: "Your staff workspace has an update",
          message: "Open the staff workspace to review the update.", link: "/member/hr",
        } })
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return result()
  } catch (error) { return result(error) }
}

export async function saveHrMember(form: FormData) {
  const member = await getCurrentMember()
  if (!member) return { success: false, message: "Sign in to continue." }
  const raw = Object.fromEntries(form)
  if (raw.action === "request" && raw.kind === "attendance_correction") raw.endDate = raw.startDate
  const parsed = memberSchema.safeParse(raw)
  if (!parsed.success) return { success: false, message: "Check the required fields and try again." }
  const data = parsed.data
  try {
    await prisma.$transaction(async (tx) => {
      const employee = await tx.hrEmployee.findUnique({ where: { memberId: member.id, ...staffAccess(internshipToday()) } })
      if (!employee) throw new HrError("Staff record not found.")
      const today = internshipToday()
      if (data.action === "contact") await tx.hrEmployee.update({ where: { id: employee.id }, data: { phone: data.phone || null } })
      if (data.action === "complete") {
        const task = await tx.hrChecklist.updateMany({ where: { employeeId: employee.id, id: data.taskId, phase: "onboarding", done: false }, data: { done: true } })
        check(task.count, "This onboarding item is no longer open.")
      }
      if (data.action === "withdraw") {
        const request = await tx.hrRequest.updateMany({ where: { id: data.requestId, employeeId: employee.id, status: "pending" }, data: { status: "withdrawn" } })
        check(request.count, "Only pending requests can be withdrawn.")
      }
      if (data.action === "request") {
        check(data.startDate >= employee.startDate && data.endDate >= data.startDate && (!employee.endDate || data.endDate <= employee.endDate), "Choose dates within your employment period.")
        if (data.kind === "leave") {
          check(data.startDate >= today && data.startDate.getUTCFullYear() === data.endDate.getUTCFullYear(), "Choose a current or future leave period within one calendar year.")
          await availableLeave(tx, employee.id, employee.annualLeaveDays, data.startDate, data.endDate)
        } else check(+data.startDate === +data.endDate && data.startDate <= today, "Choose one attendance date on or before today.")
        const overlap = await tx.hrRequest.count({ where: {
          employeeId: employee.id, kind: data.kind, status: { in: data.kind === "leave" ? ["pending", "approved"] : ["pending"] }, startDate: { lte: data.endDate }, endDate: { gte: data.startDate },
        } })
        check(!overlap, "A pending or approved request already covers this period.")
        await tx.hrRequest.create({ data: { employeeId: employee.id, kind: data.kind, startDate: data.startDate, endDate: data.endDate, reason: data.reason } })
      }
      await tx.hrAudit.create({ data: { employeeId: employee.id, actor: member.email, action: data.action } })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return result()
  } catch (error) { return result(error) }
}
