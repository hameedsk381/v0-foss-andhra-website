import type { Session } from "next-auth"
import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { isValidContentApiKey, readPresentedKey } from "@/lib/auth/api-key"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { adminRole, canAccessAdminPath, type AdminRole } from "@/lib/auth/roles"
export type { AdminRole } from "@/lib/auth/roles"

function getSessionRole(session: Session): AdminRole | null {
  return adminRole(session.user.role)
}

function isAdminUser(session: Session): boolean {
  return (session.user as any)?.userType === "admin"
}

export async function refreshAdminSession(session: Session | null): Promise<Session | null> {
  if (!session?.user || !isAdminUser(session) || !session.user.id) return null
  const admin = await prisma.admin.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  })
  if (!admin || !adminRole(admin.role)) return null
  return {
    ...session,
    user: { ...session.user, ...admin, role: admin.role.toLowerCase(), userType: "admin" },
  }
}

export function ensureAdminAccess(session: Session | null, allowedRoles: AdminRole[]) {
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (!isAdminUser(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const role = getSessionRole(session)
  if (!role || !allowedRoles.includes(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  return null
}

/** True when the request carries a valid CONTENT_API_KEY (full admin access). */
export function hasValidApiKey(): boolean {
  return isValidContentApiKey(readPresentedKey(headers()))
}

/**
 * Admin check used by every admin route. A valid CONTENT_API_KEY grants full admin access
 * (role "admin"); an invalid key is rejected outright; otherwise the login session is used.
 */
export async function requireAdminSession(allowedRoles: AdminRole[]) {
  const requestHeaders = headers()
  const presented = readPresentedKey(requestHeaders)

  if (presented) {
    if (!isValidContentApiKey(presented)) {
      return { session: null as unknown as Session, authError: NextResponse.json({ error: "Invalid API key" }, { status: 401 }) }
    }

    // Attribute API-key changes to the env admin (or the oldest admin) so author relations stay valid.
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
    const admin =
      (email ? await prisma.admin.findUnique({ where: { email } }) : null) ??
      (await prisma.admin.findFirst({ orderBy: { createdAt: "asc" } }))
    if (!admin) {
      return {
        session: null as unknown as Session,
        authError: NextResponse.json({ error: "No admin account exists to attribute this change to" }, { status: 503 }),
      }
    }

    const session = {
      user: { id: admin.id, email: admin.email, name: `${admin.name} (API key)`, role: "admin", userType: "admin" },
      expires: new Date(Date.now() + 60_000).toISOString(),
    } as unknown as Session
    return { session, authError: ensureAdminAccess(session, allowedRoles) }
  }

  const tokenSession = await getServerSession(authOptions)
  const session = tokenSession && isAdminUser(tokenSession) ? await refreshAdminSession(tokenSession) : tokenSession
  const role = session ? getSessionRole(session) : null
  const path = requestHeaders.get("x-foss-admin-path")
  const authError = ensureAdminAccess(session, allowedRoles) ??
    (role && path && !canAccessAdminPath(role, path) ? NextResponse.json({ error: "Forbidden" }, { status: 403 }) : null)
  return { session, authError }
}

export async function requireAdminAccess(allowedRoles: AdminRole[]) {
  const { authError } = await requireAdminSession(allowedRoles)
  return authError
}

// Kept for routes imported earlier; identical to the functions above.
export const requireAdminSessionOrKey = requireAdminSession
export const requireAdminAccessOrKey = requireAdminAccess
