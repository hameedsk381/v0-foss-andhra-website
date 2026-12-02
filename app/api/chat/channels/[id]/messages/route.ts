import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { rateLimit } from "@/lib/rate-limit"
import { MAX_MESSAGE_LENGTH, PAGE_SIZE, getAccessibleChannel, requireChatMember, serializeMessage } from "@/lib/chat"
import { logError } from "@/lib/logger"
import { notifyInternshipChannel } from "@/lib/internship-notify"

export const dynamic = "force-dynamic"

const sendLimit = rateLimit({ interval: 60_000 })
const bodySchema = z.object({ body: z.string().trim().min(1, "Message is empty").max(MAX_MESSAGE_LENGTH, "Message is too long") })

// GET - messages (?after=id for polling, ?before=id for older history)
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    const access = await getAccessibleChannel(params.id, member.id)
    if (!access) return NextResponse.json({ error: "Channel not found" }, { status: 404 })

    const { searchParams } = new URL(request.url)
    const query = searchParams.get("q")?.trim().slice(0, 120)
    if (query) {
      const matches = await prisma.chatMessage.findMany({
        where: { channelId: params.id, deletedAt: null, body: { contains: query, mode: "insensitive" } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: PAGE_SIZE + 1,
      })
      return NextResponse.json({ success: true, data: {
        messages: matches.slice(0, PAGE_SIZE).reverse().map((m) => serializeMessage(m, member.id)),
        hasMore: matches.length > PAGE_SIZE,
      } })
    }
    const after = searchParams.get("after")
    const before = searchParams.get("before")
    const cursorId = after ?? before
    const cursor = cursorId && await prisma.chatMessage.findFirst({
      where: { id: cursorId, channelId: params.id },
      select: { id: true, createdAt: true },
    })
    if (cursorId && !cursor) return NextResponse.json({ error: "Invalid message cursor" }, { status: 400 })

    const syncAt = new Date()
    const deletedSince = searchParams.get("deletedSince")
    const deletedAfter = deletedSince ? new Date(deletedSince) : null
    const direction = after ? "asc" : "desc"
    const comparison = after ? "gt" : "lt"
    const limit = after ? 200 : PAGE_SIZE
    const [rows, deletions] = await Promise.all([
      prisma.chatMessage.findMany({
        where: {
          channelId: params.id,
          ...(cursor ? { OR: [
            { createdAt: { [comparison]: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { [comparison]: cursor.id } },
          ] } : {}),
        },
        orderBy: [{ createdAt: direction }, { id: direction }],
        take: limit + 1,
      }),
      deletedAfter && Number.isFinite(deletedAfter.getTime())
        ? prisma.chatMessage.findMany({
            where: { channelId: params.id, deletedAt: { gte: deletedAfter, lte: syncAt } },
            select: { id: true },
          })
        : [],
    ])

    // A forward cursor acknowledges the previous response, including when this poll is empty.
    if (after && cursor) {
      await prisma.chatMember.updateMany({
        where: { id: access.membership.id, lastReadAt: { lt: cursor.createdAt } },
        data: { lastReadAt: cursor.createdAt },
      })
    }

    const page = rows.slice(0, limit)
    if (!after) page.reverse()

    return NextResponse.json({
      success: true,
      data: {
        messages: page.map((m) => serializeMessage(m, member.id)),
        hasMore: !after && rows.length > limit,
        deletedIds: deletions.map((m) => m.id),
        syncAt: syncAt.toISOString(),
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
    ])

    await notifyInternshipChannel(access.channel, member.id)
    return NextResponse.json({ success: true, data: serializeMessage(message, member.id) }, { status: 201 })
  } catch (err) {
    if (err instanceof Response) return err
    logError(err as Error, { context: "chat_message_send" })
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 })
  }
}
