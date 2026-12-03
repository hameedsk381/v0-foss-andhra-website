import { NextRequest } from "next/server"
import { expect, it, vi } from "vitest"
import middleware from "./middleware"

const fixtures = vi.hoisted(() => ({ token: vi.fn() }))
vi.mock("next-auth/jwt", () => ({ getToken: fixtures.token }))

it("forwards a trusted page path and redirects scoped roles out of unrelated admin pages", async () => {
  fixtures.token.mockResolvedValue({ userType: "admin", role: "hr" })
  const allowed = await middleware(new NextRequest("https://fossap.in/admin/hr", {
    headers: { "x-foss-admin-path": "/admin/settings" },
  }))
  expect(allowed.headers.get("x-middleware-request-x-foss-admin-path")).toBe("/admin/hr")
  const denied = await middleware(new NextRequest("https://fossap.in/admin/members"))
  expect(denied.headers.get("location")).toBe("https://fossap.in/admin/hr")
})

it("blocks internship operators from unrelated admin APIs and permits roster operations", async () => {
  fixtures.token.mockResolvedValue({ userType: "admin", role: "internship_manager" })
  expect((await middleware(new NextRequest("https://fossap.in/api/admin/members"))).status).toBe(403)
  expect((await middleware(new NextRequest("https://fossap.in/api/admin/internships/placement"))).status).toBe(200)
})
