import { beforeEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"

const { find, update, member } = vi.hoisted(() => ({ find: vi.fn(), update: vi.fn(), member: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { resourceItem: { findUnique: find, update } } }))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: member }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))

const open = () => POST(new NextRequest("http://localhost/api/resources/item/track", { method: "POST" }), { params: { id: "item" } })
const item = { id: "item", status: "published", externalUrl: "https://example.test/resource" }

beforeEach(() => {
  vi.resetAllMocks()
})

it("never exposes a published members-only file to an unauthenticated or expired member", async () => {
  find.mockResolvedValue({ ...item, access: "members" })
  expect((await open()).status).toBe(403)
  member.mockResolvedValue({ active: false })
  expect((await open()).status).toBe(403)
  expect(update).not.toHaveBeenCalled()
})

it("allows active members to open a members-only file and counts the open", async () => {
  find.mockResolvedValue({ ...item, access: "members" })
  member.mockResolvedValue({ active: true })
  const response = await open()
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ data: { url: item.externalUrl } })
  expect(update).toHaveBeenCalledWith({ where: { id: "item" }, data: { downloadCount: { increment: 1 } } })
})

it("leaves public files available and hides drafts", async () => {
  find.mockResolvedValueOnce({ ...item, access: "public" })
    .mockResolvedValueOnce({ ...item, access: "public", status: "draft" })
  expect((await open()).status).toBe(200)
  expect((await open()).status).toBe(404)
  expect(member).not.toHaveBeenCalled()
})
