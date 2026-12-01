import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireChatMember } from "@/lib/chat"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

// DELETE - members can delete their own messages (soft delete)
export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    const { member, error } = await requireChatMember()
    if (error) return error

    const result = await prisma.chatMessage.updateMany({
      where: { id: params.id, memberId: member.id, deletedAt: null },
      data: { deletedAt: new Date() },
    })
    if (result.count === 0) return NextResponse.json({ error: "Message not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (err) {
    logError(err as Error, { context: "chat_message_delete" })
    return NextResponse.json({ error: "Failed to delete message" }, { status: 500 })
  }
}
