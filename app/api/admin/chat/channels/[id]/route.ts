import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminSession } from "@/lib/auth/admin"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

const patchSchema = z.object({
  description: z.string().trim().max(300).nullable().optional(),
  isPublic: z.boolean().optional(),
  archived: z.boolean().optional(),
  domain: z.string().trim().max(80).nullable().optional(),
})

async function loadGroupChannel(id: string) {
  const channel = await prisma.chatChannel.findUnique({ where: { id } })
  return channel && channel.kind === "channel" ? channel : null
}

// PATCH - update description, visibility, domain or archive state
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError
    if (!(await loadGroupChannel(params.id))) {
      return NextResponse.json({ success: false, error: "Channel not found" }, { status: 404 })
    }

    const parsed = patchSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid update" }, { status: 400 })

    const channel = await prisma.chatChannel.update({
      where: { id: params.id },
      data: { ...parsed.data, domain: parsed.data.domain === "" ? null : parsed.data.domain },
    })
    return NextResponse.json({ success: true, data: channel })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_channel_update" })
    return NextResponse.json({ success: false, error: "Failed to update channel" }, { status: 500 })
  }
}

// DELETE - permanently delete a channel and its messages (admins only)
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["admin"])
    if (authError) return authError
    const channel = await loadGroupChannel(params.id)
    if (!channel) return NextResponse.json({ success: false, error: "Channel not found" }, { status: 404 })
    if (channel.slug === "general") {
      return NextResponse.json({ success: false, error: "#general can be archived but not deleted" }, { status: 400 })
    }
    await prisma.chatChannel.delete({ where: { id: params.id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_channel_delete" })
    return NextResponse.json({ success: false, error: "Failed to delete channel" }, { status: 500 })
  }
}
