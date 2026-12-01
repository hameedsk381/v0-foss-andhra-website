import { beforeEach, expect, it, vi } from "vitest"
import { PUT } from "./route"

const mocks = vi.hoisted(() => ({ find: vi.fn(), update: vi.fn() }))
vi.mock("@/lib/auth/admin", () => ({ requireAdminAccess: async () => null }))
vi.mock("@/lib/prisma", () => ({ prisma: { member: { findUnique: mocks.find, update: mocks.update } } }))
vi.mock("@/lib/email", () => ({ sendMemberWelcomeEmail: vi.fn() }))
vi.mock("@/lib/member/public-profile", () => ({ uniqueMemberSlug: vi.fn() }))

const update = (fields: object) => PUT(new Request("http://localhost/api/admin/members", {
  method: "PUT", body: JSON.stringify({ id: "member", ...fields }),
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.find.mockResolvedValue({ email: "member@example.test" })
  mocks.update.mockResolvedValue({ id: "member" })
})

it("rejects credentials and verification fields in ordinary edits", async () => {
  expect((await update({ emailVerified: "2026-11-01", name: "Member" })).status).toBe(400)
  expect((await update({ password: "disallowed-value" })).status).toBe(400)
  expect(mocks.update).not.toHaveBeenCalled()
})

it("rejects sign-in email changes and permits a legacy unchanged email field", async () => {
  expect((await update({ email: "other@example.test" })).status).toBe(400)
  expect(mocks.update).not.toHaveBeenCalled()
  expect((await update({ name: "New name", email: "MEMBER@example.test", expiryDate: "2027-12-01" })).status).toBe(200)
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
    data: { name: "New name", expiryDate: new Date("2027-12-01") },
  }))
})
