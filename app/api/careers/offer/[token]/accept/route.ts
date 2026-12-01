import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { strictRateLimit, getRateLimitIdentifier } from "@/lib/rate-limit"
import { logError } from "@/lib/logger"
import { sendAcceptanceConfirmation } from "@/lib/careers-emails"
import { notifyOfferAccepted } from "@/lib/careers-notify"
import { syncInternshipChat } from "@/lib/chat"

export const dynamic = "force-dynamic"

const acceptance = z.object({ offerIssuedAt: z.iso.datetime().nullable() })

// POST - the intern accepts their offer using the private link from the offer email
export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  try {
    await strictRateLimit.check(request, 10, getRateLimitIdentifier(request))

    if (!/^[a-f0-9]{48}$/.test(params.token)) {
      return NextResponse.json({ error: "Offer not found" }, { status: 404 })
    }
    const offer = await prisma.careerApplication.findUnique({
      where: { offerToken: params.token },
      include: { CareerOpening: { select: { title: true, type: true, department: true } } },
    })
    if (!offer || !offer.startDate) return NextResponse.json({ error: "Offer not found" }, { status: 404 })

    if (offer.status === "rejected") {
      return NextResponse.json({ error: "This offer is no longer valid" }, { status: 400 })
    }
    const submitted = acceptance.safeParse(await request.json().catch(() => null))
    if (!submitted.success || submitted.data.offerIssuedAt !== (offer.offerIssuedAt?.toISOString() ?? null)) {
      return NextResponse.json({ error: "Reload the offer letter and review the latest terms before accepting." }, { status: 409 })
    }
    if (offer.offerAcceptedAt) {
      return NextResponse.json({ success: true, alreadyAccepted: true })
    }
    if (offer.endDate && offer.endDate.getTime() < Date.now()) {
      return NextResponse.json({ error: "This offer has expired. Please contact us." }, { status: 400 })
    }

    const isInternship = offer.CareerOpening
      ? offer.CareerOpening.type === "internship"
      : !!offer.offerRef?.startsWith("FOSSAP/INT/")
    const startDate = offer.startDate
    const acceptedAt = new Date()
    const title = offer.CareerOpening?.title ?? (isInternship ? "Internship" : "FOSS Andhra opportunity")
    const department = offer.CareerOpening?.department?.trim() || null
    const accepted = await prisma.$transaction(async (tx) => {
      const claimed = await tx.careerApplication.updateMany({
        where: {
          id: offer.id, offerToken: params.token, offerIssuedAt: offer.offerIssuedAt,
          offerAcceptedAt: null, updatedAt: offer.updatedAt,
        },
        data: { offerAcceptedAt: acceptedAt, status: offer.status === "hired" ? "hired" : "accepted" },
      })
      if (!claimed.count) {
        const current = await tx.careerApplication.findUnique({ where: { offerToken: params.token } })
        const currentVersion = current?.offerIssuedAt?.toISOString() ?? null
        return current?.offerAcceptedAt && current.status !== "rejected" && currentVersion === submitted.data.offerIssuedAt
          ? "alreadyAccepted" : "changed"
      }
      if (isInternship) {
        await tx.internship.upsert({
          where: { applicationId: offer.id },
          create: {
            applicationId: offer.id, name: offer.name, email: offer.email.trim().toLowerCase(),
            title, department, startDate, endDate: offer.endDate, acceptedAt,
          },
          update: { startDate, endDate: offer.endDate, acceptedAt },
        })
      }
      return "accepted"
    })
    if (accepted === "alreadyAccepted") {
      return NextResponse.json({ success: true, alreadyAccepted: true })
    }
    if (accepted === "changed") {
      return NextResponse.json({ error: "This offer changed. Reload the letter before accepting." }, { status: 409 })
    }

    const followUps = await Promise.allSettled([
      sendAcceptanceConfirmation({ name: offer.name, email: offer.email }, title, startDate, isInternship),
      notifyOfferAccepted(offer.email, title, startDate),
      (async () => {
        if (!isInternship || !department) return
        const member = await prisma.member.findFirst({
          where: { email: { equals: offer.email.trim(), mode: "insensitive" } },
          select: { id: true },
        })
        if (member) await prisma.$transaction((tx) => syncInternshipChat(tx, member.id, offer.email))
      })(),
    ])
    for (const result of followUps) {
      if (result.status === "rejected") logError(result.reason as Error, { context: "career_offer_accept_follow_up" })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Response) return error
    logError(error as Error, { context: "career_offer_accept" })
    return NextResponse.json({ error: "Could not accept the offer" }, { status: 500 })
  }
}
