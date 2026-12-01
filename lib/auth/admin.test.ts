import { beforeEach, expect, it, vi } from "vitest"
import { requireAdminSession } from "./admin"

const mocks = vi.hoisted(() => ({ session: vi.fn(), admin: vi.fn() }))
vi.mock("next-auth", () => ({ getServerSession: mocks.session }))
vi.mock("next/headers", () => ({ headers: () => new Headers() }))
vi.mock("@/app/api/auth/[...nextauth]/route", () => ({ authOptions: {} }))
vi.mock("@/lib/prisma", () => ({ prisma: { admin: { findUnique: mocks.admin } } }))

const admin = { id: "admin", name: "Staff", email: "admin@example.test", role: "admin" }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.session.mockResolvedValue({ user: { ...admin, userType: "admin" }, expires: "2030-01-01" })
})

it("uses the current database role to deny a stale administrator session", async () => {
  mocks.admin.mockResolvedValue({ ...admin, role: "viewer" })
  const read = await requireAdminSession(["viewer"])
  expect(read.authError).toBeNull()
  expect(read.session?.user.role).toBe("viewer")
  expect((await requireAdminSession(["admin"])).authError?.status).toBe(403)
})

it("denies an existing session after its admin account is removed", async () => {
  mocks.admin.mockResolvedValue(null)
  expect((await requireAdminSession(["viewer", "editor", "admin"])).authError?.status).toBe(401)
})

it("allows a promoted admin according to the current role", async () => {
  mocks.session.mockResolvedValue({ user: { ...admin, role: "viewer", userType: "admin" }, expires: "2030-01-01" })
  mocks.admin.mockResolvedValue(admin)
  expect((await requireAdminSession(["admin"])).authError).toBeNull()
})
