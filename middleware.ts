import { getToken } from "next-auth/jwt"
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

const ADMIN_ROLES = new Set(["admin", "editor", "viewer"])

// Edge-runtime check of CONTENT_API_KEY (Web Crypto; compares SHA-256 digests without early exit).
async function hasValidApiKey(req: NextRequest): Promise<boolean> {
  const key = process.env.CONTENT_API_KEY?.trim()
  if (!key || key.length < 32 || /^(replace-with|change-me)/i.test(key)) return false

  const auth = req.headers.get("authorization") ?? ""
  const presented = /^bearer\s+\S/i.test(auth)
    ? auth.replace(/^bearer\s+/i, "").trim()
    : (req.headers.get("x-api-key")?.trim() ?? "")
  if (!presented) return false

  const enc = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(presented)),
    crypto.subtle.digest("SHA-256", enc.encode(key)),
  ])
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

function getRole(token: unknown): string {
  const role = (token as any)?.role
  return typeof role === "string" ? role.toLowerCase() : ""
}

function isAdminToken(token: unknown): boolean {
  const userType = (token as any)?.userType
  return userType === "admin" && ADMIN_ROLES.has(getRole(token))
}

function redirectTo(path: string, req: NextRequest) {
  return NextResponse.redirect(new URL(path, req.url))
}

export default async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  const isAuthenticated = !!token
  const userType = (token as any)?.userType

  if (pathname === "/admin/login") {
    if (!isAuthenticated) return NextResponse.next()
    return redirectTo(userType === "admin" ? "/admin" : "/member", req)
  }

  if (pathname.startsWith("/admin")) {
    if (!isAuthenticated) return redirectTo("/admin/login", req)
    if (!isAdminToken(token)) return redirectTo("/member", req)
    return NextResponse.next()
  }

  if (pathname.startsWith("/api/admin")) {
    // A valid CONTENT_API_KEY grants full admin API access. The key is verified here, so only
    // correct keys skip the session check (route handlers verify it again).
    if (!isAuthenticated && (await hasValidApiKey(req))) {
      return NextResponse.next()
    }

    if (!isAuthenticated || !isAdminToken(token)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Route handlers check the current database role.
    return NextResponse.next()
  }

  if (pathname.startsWith("/member")) {
    if (!isAuthenticated) {
      if (pathname === "/member/hr") return redirectTo("/login?callbackUrl=/member/hr", req)
      if (pathname === "/member/internships" || pathname === "/member/internships/mentor" || pathname === "/member/chat") {
        const key = pathname === "/member/chat" ? "channel" : "focus"
        const target = req.nextUrl.searchParams.get(key)
        const callbackUrl = target ? `${pathname}?${new URLSearchParams({ [key]: target })}` : pathname
        return redirectTo(`/login?${new URLSearchParams({ callbackUrl })}`, req)
      }
      return redirectTo("/login", req)
    }
    if (userType === "admin") return redirectTo("/admin", req)
    if (userType !== "member") return redirectTo("/login", req)
    return NextResponse.next()
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/admin/:path*", "/member/:path*", "/api/admin/:path*"],
}
