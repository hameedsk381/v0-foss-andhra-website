import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { activeMemberWhere, dmSlug, requireChatMember } from "@/lib/chat"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

const schema = z.object({ memberId: z.string().trim().min(1) })

// POST - open (or create) a direct message with another active member
export async function POST(request: Request) {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    const parsed = schema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ error: "Choose a member" }, { status: 400 })
    const otherId = parsed.data.memberId
    if (otherId === member.id) return NextResponse.json({ error: "You can't message yourself" }, { status: 400 })

    const other = await prisma.member.findFirst({ where: { id: otherId, ...activeMemberWhere() }, select: { id: true } })
    if (!other) return NextResponse.json({ error: "That member isn't available for chat" }, { status: 404 })

    const slug = dmSlug(member.id, other.id)
    const channel = await prisma.chatChannel.upsert({
      where: { slug },
      update: { archived: false },
      create: { slug, name: "Direct message", kind: "dm", isPublic: false },
    })
    await prisma.chatMember.createMany({
      data: [
        { channelId: channel.id, memberId: member.id },
        { channelId: channel.id, memberId: other.id },
      ],
      skipDuplicates: true,
    })

    return NextResponse.json({ success: true, data: { id: channel.id } })
  } catch (err) {
    logError(err as Error, { context: "chat_dm_open" })
    return NextResponse.json({ error: "Failed to open conversation" }, { status: 500 })
  }
}
