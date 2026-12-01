import crypto from "crypto"
import { prisma } from "@/lib/prisma"

export const RESET_TOKEN_TTL_MS = 24 * 60 * 60 * 1000
/** A still-valid token with at least this long left is re-sent instead of replaced. */
const REUSE_IF_REMAINING_MS = 60 * 60 * 1000

/**
 * Returns a set-password token for the member. A valid token with at least an hour left is
 * reused, so sending another email never breaks a link the member already received.
 */
export async function issueResetToken(memberId: string) {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    select: { resetToken: true, resetTokenExpiry: true },
  })
  if (
    member?.resetToken &&
    member.resetTokenExpiry &&
    member.resetTokenExpiry.getTime() - Date.now() > REUSE_IF_REMAINING_MS
  ) {
    return member.resetToken
  }

  const resetToken = crypto.randomBytes(32).toString("hex")
  await prisma.member.update({
    where: { id: memberId },
    data: { resetToken, resetTokenExpiry: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
  })
  return resetToken
}
