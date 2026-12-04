import { beforeEach, expect, it, vi } from "vitest"
import { sendInternshipReminders } from "./internship-reminders"

const mocks = vi.hoisted(() => ({
  find: vi.fn(), placements: vi.fn(), portal: vi.fn(), mail: vi.fn(), claim: vi.fn(), update: vi.fn(), insert: vi.fn(),
}))

vi.mock("@/lib/internship-notify", () => ({ sendInternshipNoticeEmail: mocks.mail }))
vi.mock("@/lib/push-notifications", () => ({ sendPushToUser: vi.fn() }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/prisma", () => {
  const internshipReminder = { createMany: mocks.insert, updateMany: mocks.claim, update: mocks.update }
  return {
    prisma: {
      internship: { findMany: mocks.placements },
      hrHoliday: { findUnique: async () => null },
      member: { findMany: async () => [{ id: "member", email: "intern@example.test", status: "active", emailVerified: new Date() }] },
      internshipReminder,
      $transaction: (callback: (tx: object) => unknown) => callback({
        internship: { findFirst: mocks.find },
        internshipReminder,
        notification: { create: mocks.portal },
      }),
    },
  }
})

const now = new Date("2026-12-04T06:30:00Z")
const placement = { id: "placement", email: "intern@example.test", startDate: new Date("2026-11-01"), endDate: null, attendance: [], checkIns: [], activities: [] }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.placements.mockResolvedValue([placement])
  mocks.find.mockResolvedValue(placement)
})

it("creates one portal alert and claims one email across repeat scheduler runs", async () => {
  mocks.claim.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 })
  expect(await sendInternshipReminders(now)).toEqual({ candidates: 1, portal: 1, email: 1, failed: 0 })
  expect(await sendInternshipReminders(now)).toEqual({ candidates: 1, portal: 0, email: 0, failed: 0 })
  expect(mocks.portal).toHaveBeenCalledTimes(1)
  expect(mocks.mail).toHaveBeenCalledTimes(1)
  expect(mocks.mail).toHaveBeenCalledWith("intern@example.test", expect.objectContaining({
    link: "/member/internships?focus=attendance-placement",
  }), "Open attendance")
})

it("releases an unsuccessful email lease but keeps the portal alert", async () => {
  mocks.claim.mockResolvedValue({ count: 1 })
  mocks.mail.mockRejectedValue(new Error("Mail unavailable"))
  expect(await sendInternshipReminders(now)).toEqual({ candidates: 1, portal: 1, email: 0, failed: 1 })
  expect(mocks.claim).toHaveBeenLastCalledWith(expect.objectContaining({
    where: expect.objectContaining({ emailSentAt: null, emailLeaseUntil: expect.any(Date) }),
    data: { emailLeaseUntil: null },
  }))
  expect(mocks.update).not.toHaveBeenCalled()
})

it("suppresses a reminder if the intern clocks in after the batch was read", async () => {
  mocks.find.mockResolvedValue({ ...placement, attendance: [{ date: new Date("2026-12-04"), clockIn: now, clockOut: null, correction: null }] })
  expect(await sendInternshipReminders(now)).toEqual({ candidates: 1, portal: 0, email: 0, failed: 0 })
  expect(mocks.insert).not.toHaveBeenCalled()
  expect(mocks.mail).not.toHaveBeenCalled()
})
