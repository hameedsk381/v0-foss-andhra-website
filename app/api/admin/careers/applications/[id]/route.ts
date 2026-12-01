import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminSession } from "@/lib/auth/admin"
import { APPLICATION_STATUSES } from "@/lib/careers"

export const dynamic = "force-dynamic"

const patchSchema = z.object({
  openingId: z.string().trim().min(1).max(100).optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  adminNotes: z.string().trim().max(4000).nullable().optional(),
})

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError

    const parsed = patchSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid application update" }, { status: 400 })
    }

    if (parsed.data.status === "offered") {
      return NextResponse.json(
        { success: false, error: "Use Issue offer letter to move an application to offered" },
        { status: 400 },
      )
    }

    const { openingId, ...fields } = parsed.data
    const include = { CareerOpening: { select: { title: true, type: true } } } as const

    if (openingId) {
      if (fields.status !== undefined || fields.adminNotes !== undefined) {
        return NextResponse.json({ success: false, error: "Move the internship application separately from status or notes changes" }, { status: 400 })
      }
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.careerApplication.findUnique({ where: { id: params.id }, include })
        if (!current) return { status: 404, error: "Application not found" }
        if (current.CareerOpening && current.CareerOpening.type !== "internship") {
          return { status: 400, error: "Choose an internship or general application" }
        }
        if (current.offerToken || current.offerRef || current.offerIssuedAt || current.offerAcceptedAt ||
          ["offered", "accepted", "hired"].includes(current.status)) {
          return { status: 409, error: "Internship type can be changed before an offer is issued" }
        }
        if (current.openingId === openingId) return { data: current }

        const destination = await tx.careerOpening.findFirst({
          where: { id: openingId, type: "internship", status: "open" },
          select: { id: true },
        })
        if (!destination) return { status: 400, error: "Choose an open internship" }
        const duplicate = await tx.careerApplication.findFirst({
          where: { id: { not: current.id }, openingId, email: { equals: current.email, mode: "insensitive" } },
          select: { id: true },
        })
        if (duplicate) return { status: 409, error: "This applicant already applied for that internship" }

        const moved = await tx.careerApplication.updateMany({
          where: {
            id: current.id, openingId: current.openingId, updatedAt: current.updatedAt,
            offerToken: null, offerIssuedAt: null, offerAcceptedAt: null,
          },
          data: { openingId },
        })
        if (!moved.count) return { status: 409, error: "The application changed. Refresh and try again." }
        return { data: await tx.careerApplication.findUniqueOrThrow({ where: { id: current.id }, include }) }
      })
      if (result.error) return NextResponse.json({ success: false, error: result.error }, { status: result.status })
      return NextResponse.json({ success: true, data: result.data })
    }

    const application = await prisma.careerApplication.update({
      where: { id: params.id },
      data: fields,
      include,
    })
    return NextResponse.json({ success: true, data: application })
  } catch (error) {
    console.error("Error updating career application:", error)
    return NextResponse.json({ success: false, error: "Failed to update application" }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["admin"])
    if (authError) return authError

    await prisma.$transaction(async (tx) => {
      const application = await tx.careerApplication.findUniqueOrThrow({
        where: { id: params.id },
        select: { status: true, updatedAt: true },
      })
      if (application.status === "rejected") {
        await tx.internship.updateMany({
          where: { applicationId: params.id, cancelledAt: null },
          data: { cancelledAt: new Date() },
        })
      }
      await tx.careerApplication.delete({ where: { id: params.id, updatedAt: application.updatedAt, status: application.status } })
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting career application:", error)
    return NextResponse.json({ success: false, error: "Failed to delete application" }, { status: 500 })
  }
}
