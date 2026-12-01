import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit"
import { sendPasswordResetEmail } from "@/lib/email"
import { issueResetToken } from "@/lib/member/password-reset"
import { logError } from "@/lib/logger"

export const dynamic = "force-dynamic"

const limiter = rateLimit({ interval: 15 * 60 * 1000 })
const schema = z.object({ email: z.string().trim().email().max(200) })

// Same answer whether or not the email belongs to a member, so accounts can't be discovered.
const GENERIC = {
  success: true,
  message: "If that email belongs to a member, a link to set your password is on its way. Check your inbox and spam folder.",
}

// POST { email } — email a set-password link (also recovers an expired onboarding link)
export async function POST(request: NextRequest) {
  try {
    await limiter.check(request, 5, `forgot:${getRateLimitIdentifier(request)}`)

    const parsed = schema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Enter a valid email address" }, { status: 400 })
    }
    const email = parsed.data.email.toLowerCase()
    await limiter.check(request, 3, `forgot-email:${email}`)

    const member = await prisma.member.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, name: true, email: true, status: true },
    })
    if (member && member.status !== "suspended") {
      const token = await issueResetToken(member.id)
      try {
        await sendPasswordResetEmail(member.email, { name: member.name, token })
      } catch (emailError) {
        logError(emailError as Error, { context: "forgot_password_email" })
      }
    }
    return NextResponse.json(GENERIC)
  } catch (error) {
    if (error instanceof Response) return error
    logError(error as Error, { context: "forgot_password" })
    return NextResponse.json({ success: false, error: "Something went wrong. Please try again." }, { status: 500 })
  }
}
