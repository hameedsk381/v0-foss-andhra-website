import { NextResponse } from "next/server"
import { internshipActivityHistory } from "@/lib/internship-activity"
import { getCurrentMember } from "@/lib/member/session"

export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const member = await getCurrentMember()
  if (!member) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 })
  const email = member.email.trim().toLowerCase()
  return internshipActivityHistory(request, {
    id: params.id,
    OR: [
      { email },
      { mentor: { email: { equals: email, mode: "insensitive" }, status: "approved" } },
    ],
  })
}
