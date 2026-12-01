import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminSession } from "@/lib/auth/admin"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

const addSchema = z.object({
  // One or more member emails or membership IDs, separated by commas, spaces or new lines
  identifiers: z.string().trim().min(1).max(5000),
  role: z.enum(["member", "moderator"]).optional(),
})

async function groupChannel(id: string) {
  const c = await prisma.chatChannel.findUnique({ where: { id } })
  return c && c.kind === "channel" ? c : null
}

// GET - channel members
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["viewer", "editor", "admin"])
    if (authError) return authError
    const channel = await groupChannel(params.id)
    if (!channel) return NextResponse.json({ success: false, error: "Channel not found" }, { status: 404 })

    const members = await prisma.chatMember.findMany({
      where: { channelId: params.id, ...(channel.isPublic ? {} : { role: { not: "public-auto" } }) },
      orderBy: { joinedAt: "asc" },
      select: {
        id: true,
        role: true,
        joinedAt: true,
        Member: { select: { id: true, name: true, email: true, membershipId: true, status: true } },
      },
    })
    return NextResponse.json({ success: true, data: members })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_members_list" })
    return NextResponse.json({ success: false, error: "Failed to load members" }, { status: 500 })
  }
}

// POST - add members by email or membership ID
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError
    if (!(await groupChannel(params.id))) return NextResponse.json({ success: false, error: "Channel not found" }, { status: 404 })

    const parsed = addSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ success: false, error: "Enter at least one email or membership ID" }, { status: 400 })

    const ids = Array.from(new Set(parsed.data.identifiers.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))).slice(0, 200)
    const found = await prisma.member.findMany({
      where: {
        OR: [
          { email: { in: ids.map((i) => i.toLowerCase()), mode: "insensitive" } },
          { membershipId: { in: ids } },
        ],
      },
      select: { id: true, email: true, membershipId: true },
    })

    const role = parsed.data.role ?? "member"
    const [promoted, created] = await prisma.$transaction([
      prisma.chatMember.updateMany({ where: { channelId: params.id, memberId: { in: found.map((m) => m.id) }, role: { in: ["public-auto", "internship-auto"] } }, data: { role } }),
      prisma.chatMember.createMany({ data: found.map((m) => ({ channelId: params.id, memberId: m.id, role })), skipDuplicates: true }),
    ])
    const matched = new Set(found.flatMap((m) => [m.email.toLowerCase(), m.membershipId]))
    const notFound = ids.filter((i) => !matched.has(i.toLowerCase()) && !matched.has(i))

    return NextResponse.json({ success: true, data: { added: promoted.count + created.count, notFound } })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_members_add" })
    return NextResponse.json({ success: false, error: "Failed to add members" }, { status: 500 })
  }
}

// DELETE - remove a member (?memberId=)
export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError
    const memberId = new URL(request.url).searchParams.get("memberId")
    if (!memberId) return NextResponse.json({ success: false, error: "memberId is required" }, { status: 400 })

    await prisma.chatMember.deleteMany({ where: { channelId: params.id, memberId, ChatChannel: { kind: "channel" } } })
    return NextResponse.json({ success: true })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_members_remove" })
    return NextResponse.json({ success: false, error: "Failed to remove member" }, { status: 500 })
  }
}
