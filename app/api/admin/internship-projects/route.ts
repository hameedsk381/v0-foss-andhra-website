import { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAdminSession } from "@/lib/auth/admin"
import { internshipStatus, internshipToday } from "@/lib/internships"
import { prisma } from "@/lib/prisma"

const id = z.string().min(1).max(100)
const title = z.string().trim().min(1).max(120)
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: title, goal: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("edit"), projectId: id, name: title, goal: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("milestone"), projectId: id, title, dueDate: z.iso.date() }),
  z.object({ action: z.literal("edit_milestone"), projectId: id, milestoneId: id, title, dueDate: z.iso.date() }),
  z.object({ action: z.literal("enroll"), projectId: id, internshipId: id }),
  z.object({ action: z.literal("remove"), projectId: id, internshipId: id }),
  z.object({ action: z.literal("archive"), projectId: id }),
  z.object({ action: z.literal("reopen"), projectId: id }),
])

export async function POST(request: Request) {
  const { authError } = await requireAdminSession(["admin", "internship_manager"])
  if (authError) return authError
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Check the project fields and try again." }, { status: 400 })
  const data = parsed.data

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      if (data.action === "create") {
        await tx.internshipProject.create({ data: { name: data.name, goal: data.goal } })
        return null
      }
      const project = await tx.internshipProject.findUnique({ where: { id: data.projectId } })
      if (!project) return { status: 404, error: "Project not found." }
      if (data.action === "archive" || data.action === "reopen") {
        if (data.action === "archive" && await tx.internshipTask.count({ where: {
          milestone: { projectId: project.id }, status: { not: "done" },
          internship: {
            completedAt: null, cancelledAt: null,
            AND: [
              { OR: [{ endDate: null }, { endDate: { gte: internshipToday() } }] },
              { OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }] },
            ],
          },
        } })) {
          return { status: 409, error: "Complete open tasks for active or upcoming interns before archiving." }
        }
        await tx.internshipProject.update({ where: { id: project.id }, data: { archivedAt: data.action === "archive" ? project.archivedAt ?? new Date() : null } })
        return null
      }
      if (project.archivedAt) return { status: 409, error: "Reopen this project before changing it." }
      if (data.action === "edit") {
        await tx.internshipProject.update({ where: { id: project.id }, data: { name: data.name, goal: data.goal } })
        return null
      }
      if (data.action === "milestone") {
        const dueDate = new Date(data.dueDate)
        if (dueDate < internshipToday()) return { status: 400, error: "Choose a milestone date on or after today." }
        await tx.internshipMilestone.create({ data: { projectId: project.id, title: data.title, dueDate } })
        return null
      }
      if (data.action === "edit_milestone") {
        const milestone = await tx.internshipMilestone.findFirst({ where: { id: data.milestoneId, projectId: project.id } })
        if (!milestone) return { status: 404, error: "Milestone not found." }
        const dueDate = new Date(data.dueDate)
        if (+dueDate !== +milestone.dueDate && (dueDate < internshipToday() || await tx.internshipTask.count({
          where: { milestoneId: milestone.id, dueDate: { gt: dueDate } },
        }))) return { status: 400, error: "Choose a date on or after today and the milestone’s task deadlines." }
        await tx.internshipMilestone.update({ where: { id: milestone.id }, data: { title: data.title, dueDate } })
        return null
      }
      if (data.action === "remove") {
        const linked = await tx.internshipTask.count({ where: { internshipId: data.internshipId, milestone: { projectId: project.id } } })
        if (linked) return { status: 409, error: "This intern has project task history and must stay on the roster." }
        await tx.internshipProjectMember.deleteMany({ where: { projectId: project.id, internshipId: data.internshipId } })
        return null
      }
      if (data.action === "enroll") {
        const internship = await tx.internship.findUnique({
          where: { id: data.internshipId }, include: { application: { select: { status: true } } },
        })
        if (!internship || !["active", "upcoming"].includes(internshipStatus(internship, internshipToday()))) {
          return { status: 409, error: "Select an active or upcoming internship." }
        }
        const key = { projectId: project.id, internshipId: internship.id }
        await tx.internshipProjectMember.upsert({ where: { projectId_internshipId: key }, create: key, update: {} })
      }
      return null
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return outcome ? NextResponse.json({ error: outcome.error }, { status: outcome.status }) : NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
      return NextResponse.json({ error: "The project changed. Refresh and try again." }, { status: 409 })
    }
    console.error("Could not update internship project", error)
    return NextResponse.json({ error: "Could not update the project." }, { status: 500 })
  }
}
