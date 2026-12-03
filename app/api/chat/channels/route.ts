import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { joinPublicChannels, requireChatMember, syncInternshipChat } from "@/lib/chat"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

// GET - channels and DMs the member belongs to, with unread counts
export async function GET() {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    await prisma.$transaction((tx) => syncInternshipChat(tx, member.id, member.email))
    await joinPublicChannels(member.id)

    const memberships = await prisma.chatMember.findMany({
      where: { memberId: member.id, ChatChannel: { archived: false }, OR: [{ role: { not: "public-auto" } }, { ChatChannel: { isPublic: true } }] },
      include: {
        ChatChannel: {
          include: {
            ChatMember: { select: { memberId: true, role: true, Member: { select: { name: true } } } },
          },
        },
      },
    })

    const items = await Promise.all(
      memberships.map(async (m) => {
        const c = m.ChatChannel
        const unread = await prisma.chatMessage.count({
          where: {
            channelId: c.id,
            createdAt: { gt: m.lastReadAt },
            deletedAt: null,
            OR: [{ memberId: null }, { memberId: { not: member.id } }],
          },
        })
        const other = c.kind === "dm" ? c.ChatMember.find((x) => x.memberId !== member.id) : null
        return {
          id: c.id,
          kind: c.kind,
          name: c.kind === "dm" ? other?.Member.name ?? "Former member" : c.name,
          description: c.description,
          isPublic: c.isPublic,
          canModerate: c.kind === "channel" && m.role === "moderator",
          memberCount: c.isPublic ? c.ChatMember.length : c.ChatMember.filter((entry) => entry.role !== "public-auto").length,
          unread,
          lastMessageAt: c.lastMessageAt?.toISOString() ?? null,
        }
      }),
    )

    // Channels A-Z, then DMs by most recent activity
    const channels = items.filter((i) => i.kind === "channel").sort((a, b) => a.name.localeCompare(b.name))
    const dms = items
      .filter((i) => i.kind === "dm")
      .sort((a, b) => (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""))

    return NextResponse.json({ success: true, data: { channels, dms, me: { id: member.id, name: member.name } } })
  } catch (err) {
    logError(err as Error, { context: "chat_channels_list" })
    return NextResponse.json({ error: "Failed to load chats" }, { status: 500 })
  }
}
