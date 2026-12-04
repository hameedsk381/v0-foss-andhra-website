import { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { internshipStatus, internshipToday } from "@/lib/internships"
import { notifyInternshipPerson } from "@/lib/internship-notify"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"

const id = z.string().min(1).max(100)
const note = z.string().trim().min(1).max(2000)
const evidence = z.url({ protocol: /^https?$/ }).max(500).or(z.literal(""))
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), title: z.string().trim().min(1).max(120), deliverable: note, dueDate: z.iso.date(), milestoneId: id.or(z.literal("")).optional() }),
  z.object({ action: z.literal("edit"), taskId: id, title: z.string().trim().min(1).max(120), deliverable: note, dueDate: z.iso.date() }),
  z.object({ action: z.literal("progress"), taskId: id, progress: z.string().trim().max(2000), evidenceUrl: evidence, blocker: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal("submit"), taskId: id, progress: note, evidenceUrl: evidence, blocker: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal("review"), taskId: id, decision: z.enum(["done", "changes_requested"]), feedback: z.string().trim().max(2000) }),
])

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const member = await getCurrentMember()
  if (!member) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    const fields = parsed.error.flatten().fieldErrors
    return NextResponse.json({ error: "Check the highlighted fields.", fields }, { status: 400 })
  }
  const data = parsed.data
  const email = member.email.trim().toLowerCase()
  const planning = data.action === "assign" || data.action === "edit"
  const mentorAction = planning || data.action === "review"
  const today = internshipToday()

  try {
    const result = await prisma.$transaction(async (tx) => {
      const internship = await tx.internship.findFirst({
        where: { id: params.id, ...(mentorAction ? {
          NOT: { email }, mentor: { email: { equals: email, mode: "insensitive" }, status: "approved" },
        } : { email }) },
        include: { application: { select: { status: true } }, mentor: { select: { email: true, status: true } } },
      })
      if (!internship) return { status: 404, error: "Internship not found." }
      const status = internshipStatus(internship, today)
      const allowed = planning ? ["active", "upcoming"] : mentorAction ? ["active", "ended"] : ["active"]
      if (!allowed.includes(status)) return { status: 409, error: "This internship is currently closed to this action." }

      if (planning) {
        const existing = data.action === "edit" ? await tx.internshipTask.findFirst({
          where: { id: data.taskId, internshipId: internship.id },
        }) : null
        if (data.action === "edit" && !existing) return { status: 404, error: "Task not found." }
        if (existing && !["todo", "in_progress", "changes_requested"].includes(existing.status)) {
          return { status: 409, error: "Only tasks that are open for work can be edited." }
        }
        const dueDate = new Date(data.dueDate)
        if ((!existing || +dueDate !== +existing.dueDate) && (dueDate < today || dueDate < internship.startDate || (internship.endDate && dueDate > internship.endDate))) {
          return { status: 400, error: "Choose a future or current date within the internship.", fields: { dueDate: ["Choose a future or current date within the internship."] } }
        }
        const milestoneId = existing?.milestoneId ?? (data.action === "assign" ? data.milestoneId : null)
        if (milestoneId) {
          const milestone = await tx.internshipMilestone.findFirst({
            where: { id: milestoneId, project: { archivedAt: null, members: { some: { internshipId: internship.id } } } },
          })
          if (!milestone || dueDate > milestone.dueDate) {
            return { status: 400, error: "Choose an active project milestone and a task due date by that milestone.", fields: { milestoneId: ["This milestone is unavailable or ends before the task is due."] } }
          }
        }
        const details = { title: data.title, deliverable: data.deliverable, dueDate }
        const saved = existing
          ? await tx.internshipTask.update({ where: { id: existing.id }, data: details })
          : await tx.internshipTask.create({ data: { ...details, internshipId: internship.id, milestoneId: milestoneId || null } })
        return { taskId: saved.id, recipient: internship.email, title: `${existing ? "Internship task updated" : "New internship task"}: ${data.title}` }
      }

      const task = await tx.internshipTask.findFirst({
        where: { id: data.taskId, internshipId: internship.id },
        include: { milestone: { select: { project: { select: { archivedAt: true } } } } },
      })
      if (!task) return { status: 404, error: "Task not found." }
      if (task.milestone?.project.archivedAt) return { status: 409, error: "This project is archived." }
      if (data.action === "review") {
        if (task.status !== "in_review") return { status: 409, error: "This task is no longer waiting for review. Refresh to see the latest status." }
        if (data.decision === "changes_requested" && !data.feedback) return { status: 400, error: "Explain what needs to change.", fields: { feedback: ["Explain what needs to change."] } }
        await tx.internshipTask.update({ where: { id: task.id }, data: { status: data.decision, feedback: data.feedback || null } })
        return { taskId: task.id, recipient: internship.email, title: data.decision === "done" ? `Task approved: ${task.title}` : `Changes requested: ${task.title}` }
      }

      if (!["todo", "in_progress", "changes_requested"].includes(task.status)) {
        return { status: 409, error: "This task is locked while in review or after approval." }
      }
      const submitting = data.action === "submit"
      const clearingBlocker = !!task.blocker && data.blocker === ""
      if (!submitting && !data.progress && !data.blocker && !clearingBlocker) {
        return { status: 400, error: "Add a progress note or describe what’s blocking you.", fields: { progress: ["Add a progress note or describe a blocker."] } }
      }
      if (submitting && (data.blocker ?? task.blocker)) {
        return { status: 400, error: "Clear the blocker before submitting for review.", fields: { blocker: ["Clear this field once the blocker is resolved."] } }
      }
      if (submitting && internship.mentor?.status !== "approved") return { status: 409, error: "An approved mentor is needed before you can submit work for review." }
      await tx.internshipTask.update({
        where: { id: task.id },
        data: {
          ...(data.progress ? { progress: data.progress, progressUpdatedAt: new Date() } : {}),
          evidenceUrl: data.evidenceUrl || null,
          blocker: submitting ? null : data.blocker === undefined ? task.blocker : data.blocker || null,
          status: submitting ? "in_review" : task.status === "changes_requested" ? task.status : "in_progress",
        },
      })
      return { taskId: task.id, recipient: submitting ? internship.mentor?.email : null, title: `Task ready for review: ${task.title}` }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if ("error" in result) return NextResponse.json({ error: result.error, fields: result.fields }, { status: result.status })
    if (result.recipient) {
      const workspace = data.action === "submit" ? "/member/internships/mentor" : "/member/internships"
      await notifyInternshipPerson(result.recipient, {
        type: "internship_task",
        title: result.title,
        message: "Open the internship workspace to see the task and its latest status.",
        link: `${workspace}?focus=task-${encodeURIComponent(result.taskId)}`,
      }).catch((error) => console.error("Could not notify internship task recipient", error))
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "The task changed. Refresh and try again." }, { status: 409 })
    }
    console.error("Could not update internship task", error)
    return NextResponse.json({ error: "Could not save the task. Please try again." }, { status: 500 })
  }
}
