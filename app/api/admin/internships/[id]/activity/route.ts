import { requireAdminAccess } from "@/lib/auth/admin"
import { internshipActivityHistory } from "@/lib/internship-activity"

export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const authError = await requireAdminAccess(["admin", "editor", "viewer", "internship_manager"])
  if (authError) return authError
  return internshipActivityHistory(request, { id: params.id })
}
