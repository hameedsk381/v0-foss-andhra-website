import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { activeMemberWhere, requireChatMember } from "@/lib/chat"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

// GET - search active members to start a DM. Only names are shared, never emails or phones.
export async function GET(request: NextRequest) {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 60)
    if (q.length < 2) return NextResponse.json({ success: true, data: [] })

    const members = await prisma.member.findMany({
      where: {
        ...activeMemberWhere(),
        id: { not: member.id },
        name: { contains: q, mode: "insensitive" },
      },
      select: { id: true, name: true, organization: true },
      orderBy: { name: "asc" },
      take: 20,
    })
    return NextResponse.json({ success: true, data: members })
  } catch (err) {
    logError(err as Error, { context: "chat_directory" })
    return NextResponse.json({ error: "Search failed" }, { status: 500 })
  }
}
