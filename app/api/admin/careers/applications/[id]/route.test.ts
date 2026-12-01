import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PATCH } from "./route"

const { application, opening } = vi.hoisted(() => ({
  application: { findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
  opening: { findFirst: vi.fn() },
}))

vi.mock("@/lib/auth/admin", () => ({ requireAdminSession: async () => ({}) }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (run: (tx: unknown) => unknown) => run({ careerApplication: application, careerOpening: opening }),
  },
}))

const current = {
  id: "application", openingId: "old", email: "member@example.test", status: "reviewing",
  updatedAt: new Date(), CareerOpening: { type: "internship" },
}
const move = () => PATCH(new NextRequest("http://localhost/api/admin/careers/applications/application", {
  method: "PATCH", body: JSON.stringify({ openingId: "new" }),
}), { params: { id: current.id } })

beforeEach(() => {
  vi.resetAllMocks()
  application.findUnique.mockResolvedValue(current)
  opening.findFirst.mockResolvedValue({ id: "new" })
  application.updateMany.mockResolvedValue({ count: 1 })
  application.findUniqueOrThrow.mockResolvedValue({ ...current, openingId: "new", CareerOpening: { title: "New internship", type: "internship" } })
})

describe("changing internship type", () => {
  it("moves the existing application and returns the new opening", async () => {
    const res = await move()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { id: current.id, openingId: "new", status: "reviewing", CareerOpening: { title: "New internship" } } })
    expect(application.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { openingId: "new" } }))
  })

  it("rejects a change after an offer has been issued", async () => {
    application.findUnique.mockResolvedValue({ ...current, offerToken: "issued" })
    expect((await move()).status).toBe(409)
    expect(application.updateMany).not.toHaveBeenCalled()
  })

  it("rejects a duplicate application for the destination", async () => {
    application.findFirst.mockResolvedValue({ id: "duplicate" })
    expect((await move()).status).toBe(409)
    expect(application.updateMany).not.toHaveBeenCalled()
  })
})
