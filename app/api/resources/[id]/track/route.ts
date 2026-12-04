import { NextRequest, NextResponse } from "next/server"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"
import { isWebResourceUrl } from "@/lib/resources"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

// POST - count an open/download click; returns the external URL for the client to open
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const item = await prisma.resourceItem.findUnique({
      where: { id: params.id },
      select: { id: true, externalUrl: true, status: true, access: true },
    })
    if (!item || item.status !== "published" || !isWebResourceUrl(item.externalUrl)) {
      return NextResponse.json({ success: false, error: "Resource not found" }, { status: 404 })
    }
    if (item.access === "members" && !(await getCurrentMember())?.active) {
      return NextResponse.json({ success: false, error: "Active membership required" }, { status: 403 })
    }
    await prisma.resourceItem.update({
      where: { id: item.id },
      data: { downloadCount: { increment: 1 } },
    })
    return NextResponse.json({ success: true, data: { url: item.externalUrl } })
  } catch (error) {
    logError(error as Error, { context: "resources_track" })
    return NextResponse.json({ success: false, error: "Failed to track" }, { status: 500 })
  }
}
