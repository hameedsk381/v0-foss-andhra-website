import { beforeEach, describe, expect, it, vi } from "vitest"
import { PATCH } from "./route"

const mocks = vi.hoisted(() => ({
  member: vi.fn(), internship: vi.fn(), update: vi.fn(), checkIn: vi.fn(), upsert: vi.fn(), feedback: vi.fn(),
}))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: mocks.member }))
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (run: (tx: unknown) => unknown) => run({
    internship: { findFirst: mocks.internship, update: mocks.update },
    internshipCheckIn: { findUnique: mocks.checkIn, upsert: mocks.upsert, updateMany: mocks.feedback },
  }) },
}))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/internships", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/internships")>()),
  internshipToday: () => new Date("2026-12-01T00:00:00.000Z"),
}))

const record = { id: "internship", startDate: new Date("2026-11-01"), endDate: null, application: null }
const checkIn = { action: "check-in", weekStart: "2026-11-30", workDone: " Set up the project ", nextSteps: "Write tests", blockers: "" }

const patch = (body: object) => PATCH(new Request("http://localhost/internships/internship", {
  method: "PATCH", body: JSON.stringify(body),
}), { params: { id: record.id } })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.member.mockResolvedValue({ email: "Member@example.test", name: "Member" })
  mocks.internship.mockResolvedValue(record)
})

describe("internship check-ins", () => {
  it("saves one check-in per internship and Monday in IST", async () => {
    expect((await patch(checkIn)).status).toBe(200)
    expect(mocks.internship).toHaveBeenCalledWith(expect.objectContaining({ where: { id: record.id, email: "member@example.test" } }))
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { internshipId_weekStart: { internshipId: record.id, weekStart: new Date("2026-11-30") } },
      update: { workDone: "Set up the project", nextSteps: "Write tests", blockers: null },
    }))
  })

  it("blocks stale form submissions and edits after mentor review", async () => {
    expect((await patch({ ...checkIn, weekStart: "2026-11-23" })).status).toBe(409)
    mocks.checkIn.mockResolvedValue({ feedbackAt: new Date() })
    expect((await patch(checkIn)).status).toBe(409)
    expect(mocks.upsert).not.toHaveBeenCalled()
  })

  it("scopes review to the assigned approved mentor and the selected internship", async () => {
    mocks.feedback.mockResolvedValue({ count: 1 })
    expect((await patch({ action: "feedback", checkInId: "week", feedback: "Add coverage" })).status).toBe(200)
    expect(mocks.internship).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: record.id, NOT: { email: "member@example.test" },
        mentor: { email: { equals: "member@example.test", mode: "insensitive" }, status: "approved" },
      },
    }))
    expect(mocks.feedback).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "week", internshipId: record.id } }))
  })
})
