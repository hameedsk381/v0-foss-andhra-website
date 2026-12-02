import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { isPushEndpoint } from "@/lib/push-endpoint"
import { z } from "zod"

export const dynamic = "force-dynamic"

const subscriptionInput = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  keys: z.object({ p256dh: z.string().min(1).max(256), auth: z.string().min(1).max(128) }),
})

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 })
  const endpoint = request.nextUrl.searchParams.get("endpoint")
  if (!endpoint || !isPushEndpoint(endpoint)) return NextResponse.json({ subscribed: false })
  const subscription = await prisma.pushSubscription.findFirst({
    where: { endpoint, userId: session.user.id }, select: { id: true },
  })
  return NextResponse.json({ subscribed: !!subscription })
}

// POST - Subscribe to push notifications
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    const userId = session?.user?.id
    if (!userId) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 })

    const parsed = subscriptionInput.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid subscription data" },
        { status: 400 }
      )
    }
    const { endpoint, keys } = parsed.data
    const existing = await prisma.pushSubscription.findUnique({
      where: { endpoint }, select: { userId: true, p256dh: true, auth: true },
    })
    if (existing && existing.userId !== userId && (existing.p256dh !== keys.p256dh || existing.auth !== keys.auth)) {
      return NextResponse.json({ error: "This browser subscription could not be verified" }, { status: 409 })
    }

    // Store or update subscription
    const subscription = await prisma.pushSubscription.upsert({
      where: { endpoint },
      update: {
        p256dh: keys.p256dh,
        auth: keys.auth,
        userId,
        userAgent: request.headers.get("user-agent") || undefined,
        updatedAt: new Date(),
      },
      create: {
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userId,
        userAgent: request.headers.get("user-agent") || undefined,
      },
    })

    return NextResponse.json({
      success: true,
      data: { id: subscription.id },
    })
  } catch (error) {
    console.error("Error subscribing to push:", error)
    return NextResponse.json(
      { error: "Failed to subscribe to push notifications" },
      { status: 500 }
    )
  }
}

// DELETE - Unsubscribe from push notifications
export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    const userId = session?.user?.id
    if (!userId) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 })
    const body = await request.json()
    const { endpoint } = body

    if (typeof endpoint !== "string" || !isPushEndpoint(endpoint)) {
      return NextResponse.json(
        { error: "Endpoint is required" },
        { status: 400 }
      )
    }

    await prisma.pushSubscription.deleteMany({
      where: { endpoint, userId },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error unsubscribing from push:", error)
    return NextResponse.json(
      { error: "Failed to unsubscribe" },
      { status: 500 }
    )
  }
}

