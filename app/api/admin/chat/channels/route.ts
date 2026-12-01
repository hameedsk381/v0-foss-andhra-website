import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminSession } from "@/lib/auth/admin"
import { slugify } from "@/lib/careers"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

// Not exported: route files may only export HTTP handlers and route config.
const channelSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(60),
  description: z.string().trim().max(300).optional().nullable(),
  isPublic: z.boolean().optional(),
  domain: z.string().trim().max(80).optional().nullable(),
})

// GET - all group channels (DMs are private and not listed)
export async function GET() {
  try {
    const { authError } = await requireAdminSession(["viewer", "editor", "admin"])
    if (authError) return authError

    const channels = await prisma.chatChannel.findMany({
      where: { kind: "channel" },
      orderBy: [{ archived: "asc" }, { name: "asc" }],
      include: { _count: { select: { ChatMember: true, ChatMessage: true } } },
    })
    return NextResponse.json({ success: true, data: channels })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_channels_list" })
    return NextResponse.json({ success: false, error: "Failed to load channels" }, { status: 500 })
  }
}

// POST - create a channel
export async function POST(request: NextRequest) {
  try {
    const { authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError

    const parsed = channelSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid channel" }, { status: 400 })
    }
    const slug = slugify(parsed.data.name)
    if (!slug || slug.startsWith("dm-")) {
      return NextResponse.json({ success: false, error: "Choose a different name" }, { status: 400 })
    }
    if (await prisma.chatChannel.findUnique({ where: { slug } })) {
      return NextResponse.json({ success: false, error: "A channel with this name already exists" }, { status: 400 })
    }

    const channel = await prisma.chatChannel.create({
      data: {
        slug,
        name: slug,
        description: parsed.data.description || null,
        isPublic: parsed.data.isPublic ?? false,
        domain: parsed.data.domain || null,
        kind: "channel",
      },
    })
    return NextResponse.json({ success: true, data: channel }, { status: 201 })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_channel_create" })
    return NextResponse.json({ success: false, error: "Failed to create channel" }, { status: 500 })
  }
}
