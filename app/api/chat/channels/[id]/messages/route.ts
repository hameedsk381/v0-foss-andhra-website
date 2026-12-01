import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { rateLimit } from "@/lib/rate-limit"
import { MAX_MESSAGE_LENGTH, getAccessibleChannel, readMessages, requireChatMember, serializeMessage } from "@/lib/chat"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

const sendLimit = rateLimit({ interval: 60_000 })
const bodySchema = z.object({ body: z.string().trim().min(1, "Message is empty").max(MAX_MESSAGE_LENGTH, "Message is too long") })

// GET - messages (?after=ISO for polling, ?before=ISO for older history); marks the channel read
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    const access = await getAccessibleChannel(params.id, member.id)
    if (!access) return NextResponse.json({ error: "Channel not found" }, { status: 404 })

    const { searchParams } = new URL(request.url)
    const rows = await readMessages(params.id, {
      after: searchParams.get("after"),
      before: searchParams.get("before"),
    })

    await prisma.chatMember.update({ where: { id: access.membership.id }, data: { lastReadAt: new Date() } })

    return NextResponse.json({
      success: true,
      data: {
        messages: rows.map((m) => serializeMessage(m, member.id)),
        hasMore: !searchParams.get("after") && rows.length >= 50,
      },
    })
  } catch (err) {
    logError(err as Error, { context: "chat_messages_get" })
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 })
  }
}

// POST - send a message
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    await sendLimit.check(request, 30, `chat:${member.id}`)

    const access = await getAccessibleChannel(params.id, member.id)
    if (!access) return NextResponse.json({ error: "Channel not found" }, { status: 404 })

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid message" }, { status: 400 })
    }

    const now = new Date()
    const [message] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: { channelId: params.id, memberId: member.id, authorName: member.name, body: parsed.data.body },
      }),
      prisma.chatChannel.update({ where: { id: params.id }, data: { lastMessageAt: now } }),
      prisma.chatMember.update({ where: { id: access.membership.id }, data: { lastReadAt: now } }),
    ])

    return NextResponse.json({ success: true, data: serializeMessage(message, member.id) }, { status: 201 })
  } catch (err) {
    if (err instanceof Response) return err
    logError(err as Error, { context: "chat_message_send" })
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 })
  }
}
