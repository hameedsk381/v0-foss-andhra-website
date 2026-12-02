import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminSession } from "@/lib/auth/admin"
import { MAX_MESSAGE_LENGTH, readMessages, serializeMessage } from "@/lib/chat"
import { logError } from "@/lib/logger"
import { notifyInternshipChannel } from "@/lib/internship-notify"

export const dynamic = "force-dynamic"

const bodySchema = z.object({ body: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH) })

async function groupChannel(id: string) {
  const c = await prisma.chatChannel.findUnique({ where: { id } })
  return c && c.kind === "channel" ? c : null
}

// GET - read a group channel (moderation). DMs are not readable here.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["viewer", "editor", "admin"])
    if (authError) return authError
    if (!(await groupChannel(params.id))) return NextResponse.json({ success: false, error: "Channel not found" }, { status: 404 })

    const { searchParams } = new URL(request.url)
    const rows = await readMessages(params.id, { after: searchParams.get("after"), before: searchParams.get("before") })
    return NextResponse.json({ success: true, data: { messages: rows.map((m) => ({ ...serializeMessage(m, null), body: m.body })) } })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_messages_get" })
    return NextResponse.json({ success: false, error: "Failed to load messages" }, { status: 500 })
  }
}

// POST - post as the FOSS Andhra team (e.g. announcements)
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { session, authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError
    const channel = await groupChannel(params.id)
    if (!channel || channel.archived) return NextResponse.json({ success: false, error: "Channel not found" }, { status: 404 })

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ success: false, error: "Message is empty or too long" }, { status: 400 })

    const adminName = String((session?.user as { name?: string } | undefined)?.name ?? "").replace(/\s*\(API key\)$/, "")
    const now = new Date()
    const [message] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          channelId: params.id,
          memberId: null,
          authorName: adminName ? `${adminName} · FOSS Andhra Team` : "FOSS Andhra Team",
          body: parsed.data.body,
        },
      }),
      prisma.chatChannel.update({ where: { id: params.id }, data: { lastMessageAt: now } }),
    ])
    await notifyInternshipChannel(channel)
    return NextResponse.json({ success: true, data: serializeMessage(message, null) }, { status: 201 })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_message_post" })
    return NextResponse.json({ success: false, error: "Failed to post message" }, { status: 500 })
  }
}
