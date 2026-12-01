import { NextResponse } from "next/server"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// GET - total unread chat messages, for the sidebar badge (0 when chat isn't available)
export async function GET() {
  try {
    const member = await getCurrentMember()
    if (!member?.active) return NextResponse.json({ success: true, data: { unread: 0 } })

    const memberships = await prisma.chatMember.findMany({
      where: { memberId: member.id, ChatChannel: { archived: false } },
      select: { channelId: true, lastReadAt: true },
    })
    const counts = await Promise.all(
      memberships.map((m) =>
        prisma.chatMessage.count({
          where: { channelId: m.channelId, createdAt: { gt: m.lastReadAt }, deletedAt: null, NOT: { memberId: member.id } },
        }),
      ),
    )
    return NextResponse.json({ success: true, data: { unread: counts.reduce((a, b) => a + b, 0) } })
  } catch {
    return NextResponse.json({ success: true, data: { unread: 0 } })
  }
}
