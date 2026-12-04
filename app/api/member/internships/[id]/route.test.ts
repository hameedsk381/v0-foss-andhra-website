import { beforeEach, describe, expect, it, vi } from "vitest"
import { PATCH } from "./route"
import { GET as getActivityHistory } from "./activity/route"

const mocks = vi.hoisted(() => ({
  member: vi.fn(), internship: vi.fn(), update: vi.fn(), checkIn: vi.fn(), upsert: vi.fn(), feedback: vi.fn(),
  activity: vi.fn(), history: vi.fn(), today: vi.fn(),
}))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: mocks.member }))
vi.mock("@/lib/prisma", () => ({
  prisma: { internshipActivity: { findMany: mocks.history }, $transaction: (run: (tx: unknown) => unknown) => run({
    internship: { findFirst: mocks.internship, update: mocks.update },
    internshipCheckIn: { findUnique: mocks.checkIn, upsert: mocks.upsert, updateMany: mocks.feedback },
    internshipActivity: { upsert: mocks.activity },
  }) },
}))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/internship-notify", () => ({ notifyInternshipPerson: vi.fn() }))
vi.mock("@/lib/internships", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/internships")>()),
  internshipToday: mocks.today,
}))

const record = { id: "internship", startDate: new Date("2026-11-01"), endDate: null, application: null }
const checkIn = { action: "check-in", weekStart: "2026-11-30", workDone: " Set up the project ", nextSteps: "Write tests", blockers: "" }
const activity = { action: "activity", date: "2026-11-30", workDone: " Built an automation ", outcome: "Reduced manual steps", minutes: 90, evidenceUrl: "https://example.test/work" }

const patch = (body: object) => PATCH(new Request("http://localhost/internships/internship", {
  method: "PATCH", body: JSON.stringify(body),
}), { params: { id: record.id } })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.member.mockResolvedValue({ email: "Member@example.test", name: "Member" })
  mocks.internship.mockResolvedValue(record)
  mocks.upsert.mockResolvedValue({ id: "check-in" })
  mocks.today.mockReturnValue(new Date("2026-12-01"))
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

  it("allows a missed final-week check-in on Monday only", async () => {
    mocks.internship.mockResolvedValue({ ...record, endDate: new Date("2026-12-04") })
    mocks.today.mockReturnValue(new Date("2026-12-07"))
    expect((await patch(checkIn)).status).toBe(200)
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { internshipId_weekStart: { internshipId: record.id, weekStart: new Date("2026-11-30") } },
    }))
    expect((await patch({ ...checkIn, weekStart: "2026-12-07" })).status).toBe(409)
    mocks.today.mockReturnValue(new Date("2026-12-08"))
    expect((await patch(checkIn)).status).toBe(409)
    expect(mocks.upsert).toHaveBeenCalledTimes(1)
  })

  it("keeps check-ins closed when a cancelled internship has no linked application", async () => {
    mocks.internship.mockResolvedValue({ ...record, cancelledAt: new Date("2026-11-30") })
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

  it("saves one day of activity for the signed-in intern", async () => {
    expect((await patch(activity)).status).toBe(200)
    expect(mocks.internship).toHaveBeenCalledWith(expect.objectContaining({ where: { id: record.id, email: "member@example.test" } }))
    expect(mocks.activity).toHaveBeenCalledWith(expect.objectContaining({
      where: { internshipId_activityDate: { internshipId: record.id, activityDate: new Date("2026-11-30") } },
      update: { workDone: "Built an automation", outcome: "Reduced manual steps", minutes: 90, evidenceUrl: "https://example.test/work" },
    }))
  })

  it("rejects future and prior-week activity, invalid minutes, and unsafe evidence links", async () => {
    expect((await patch({ ...activity, date: "2026-12-02" })).status).toBe(409)
    expect((await patch({ ...activity, date: "2026-11-29" })).status).toBe(409)
    expect((await patch({ ...activity, minutes: 1441 })).status).toBe(400)
    expect((await patch({ ...activity, evidenceUrl: "javascript:alert(1)" })).status).toBe(400)
    expect(mocks.activity).not.toHaveBeenCalled()
  })

  it("validates the entire weekly grid before saving any days", async () => {
    const second = { ...activity, date: "2026-12-01" }
    const invalid = await patch({ action: "activity_week", rows: [activity, { ...second, minutes: 0 }] })
    expect(invalid.status).toBe(400)
    expect((await invalid.json()).fields).toHaveProperty(["rows.1.minutes"])
    expect((await patch({ action: "activity_week", rows: [activity, activity] })).status).toBe(400)
    expect((await patch({ action: "activity_week", rows: [activity, { ...second, date: "2026-12-02" }] })).status).toBe(409)
    expect(mocks.activity).not.toHaveBeenCalled()
    expect((await patch({ action: "activity_week", rows: [activity, second] })).status).toBe(200)
    expect(mocks.activity).toHaveBeenCalledTimes(2)
  })

  it("requires sign-in and scopes older entries to the intern or assigned approved mentor", async () => {
    const history = () => getActivityHistory(new Request("http://localhost/activity?before=2026-11-30"), { params: { id: record.id } })
    mocks.member.mockResolvedValueOnce(null)
    expect((await history()).status).toBe(401)
    expect(mocks.history).not.toHaveBeenCalled()

    mocks.history.mockResolvedValue([])
    expect(await (await history()).json()).toEqual({ entries: [], hasMore: false })
    expect(mocks.history).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        internship: { id: record.id, OR: [
          { email: "member@example.test" },
          { mentor: { email: { equals: "member@example.test", mode: "insensitive" }, status: "approved" } },
        ] },
        activityDate: { lt: new Date("2026-11-30") },
      },
    }))
  })
})
