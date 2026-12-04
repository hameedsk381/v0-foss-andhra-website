import { beforeEach, expect, it, vi } from "vitest"
import { POST } from "./route"

const mocks = vi.hoisted(() => ({
  member: vi.fn(),
  notify: vi.fn(),
  internship: vi.fn(),
  find: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
}))

vi.mock("@/lib/internship-notify", () => ({ notifyInternshipPerson: mocks.notify }))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: mocks.member }))
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (run: (tx: unknown) => unknown) => run({
    internship: { findFirst: mocks.internship },
    internshipAttendance: { findUnique: mocks.find, upsert: mocks.upsert, update: mocks.update },
  }) },
}))

const post = (data: object) => POST(new Request("http://localhost/attendance", { method: "POST", body: JSON.stringify(data) }), { params: { id: "placement" } })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.member.mockResolvedValue({ email: "intern@example.test" })
  mocks.upsert.mockResolvedValue({ id: "correction" })
  mocks.internship.mockResolvedValue({ id: "placement", email: "intern@example.test", startDate: new Date("2025-01-01"), application: null, mentor: { status: "approved", email: "mentor@example.test" } })
})

it("records the clock-in once and scopes lookup to the intern’s placement", async () => {
  expect((await post({ action: "clock_in" })).status).toBe(200)
  expect(mocks.internship).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "placement", email: "intern@example.test" } }))
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ clockIn: expect.any(Date) }) }))
  mocks.find.mockResolvedValue({ clockIn: new Date() })
  expect((await post({ action: "clock_in" })).status).toBe(200)
  expect(mocks.upsert).toHaveBeenCalledTimes(1)
})

it("requires an existing clock-in before clock-out", async () => {
  expect((await post({ action: "clock_out" })).status).toBe(409)
  expect(mocks.update).not.toHaveBeenCalled()
  mocks.find.mockResolvedValue({ clockIn: new Date() })
  expect((await post({ action: "clock_out" })).status).toBe(200)
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: { clockOut: expect.any(Date) } }))
})

it("keeps IST corrections pending until the assigned mentor approves them", async () => {
  expect((await post({ action: "request", date: "2025-06-02", start: "09:00", end: "17:00", reason: "Missed both punches." })).status).toBe(200)
  expect(mocks.notify).toHaveBeenCalledWith("mentor@example.test", expect.objectContaining({
    link: "/member/internships/mentor?focus=correction-correction",
  }))
  const requestedIn = new Date("2025-06-02T03:30:00Z")
  const requestedOut = new Date("2025-06-02T11:30:00Z")
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
    update: expect.objectContaining({ correction: "pending", requestedIn, requestedOut }),
  }))
  mocks.member.mockResolvedValue({ email: "mentor@example.test" })
  mocks.find.mockResolvedValue({ id: "correction", correction: "pending", requestedIn, requestedOut })
  const review = { action: "review", date: "2025-06-02", decision: "approved", note: "Verified." }
  mocks.internship.mockResolvedValueOnce(null)
  expect((await post(review)).status).toBe(404)
  expect(mocks.update).not.toHaveBeenCalled()
  expect((await post(review)).status).toBe(200)
  expect(mocks.notify).toHaveBeenLastCalledWith("intern@example.test", expect.objectContaining({
    link: "/member/internships?focus=correction-correction",
  }))
  expect(mocks.internship).toHaveBeenLastCalledWith(expect.objectContaining({
    where: { id: "placement", NOT: { email: "mentor@example.test" }, mentor: { email: { equals: "mentor@example.test", mode: "insensitive" }, status: "approved" } },
  }))
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ clockIn: requestedIn, clockOut: requestedOut, correction: "approved" }),
  }))
})
