import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdminSession } from "@/lib/auth/admin"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

// DELETE - moderators remove a message from a group channel (soft delete)
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { authError } = await requireAdminSession(["editor", "admin"])
    if (authError) return authError

    const result = await prisma.chatMessage.updateMany({
      where: { id: params.id, deletedAt: null, ChatChannel: { kind: "channel" } },
      data: { deletedAt: new Date() },
    })
    if (result.count === 0) return NextResponse.json({ success: false, error: "Message not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    logError(error as Error, { context: "admin_chat_message_delete" })
    return NextResponse.json({ success: false, error: "Failed to delete message" }, { status: 500 })
  }
}
