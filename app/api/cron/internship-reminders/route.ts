import { createHash, timingSafeEqual } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { sendInternshipReminders } from "@/lib/internship-reminders"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const digest = (value: string) => createHash("sha256").update(value).digest()

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ success: false, error: "Scheduler secret is not configured" }, { status: 503 })
  const provided = request.headers.get("x-cron-secret") ?? ""
  if (!timingSafeEqual(digest(secret), digest(provided))) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
  }

  try {
    const totals = await sendInternshipReminders()
    return NextResponse.json({ success: totals.failed === 0, ...totals }, { status: totals.failed ? 502 : 200 })
  } catch (error) {
    logError(error as Error, { context: "internship_reminder_cron" })
    return NextResponse.json({ success: false, error: "Could not run internship reminders" }, { status: 500 })
  }
}
