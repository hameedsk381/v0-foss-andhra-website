import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "./route"

const mocks = vi.hoisted(() => ({
  find: vi.fn(), claim: vi.fn(), upsert: vi.fn(), email: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    careerApplication: { findUnique: mocks.find },
    member: { findFirst: vi.fn() },
    $transaction: (run: (tx: unknown) => unknown) => run({
      careerApplication: { findUnique: mocks.find, updateMany: mocks.claim },
      internship: { upsert: mocks.upsert },
    }),
  },
}))
vi.mock("@/lib/rate-limit", () => ({
  strictRateLimit: { check: vi.fn() }, getRateLimitIdentifier: vi.fn(),
}))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/chat", () => ({ syncInternshipChat: vi.fn() }))
vi.mock("@/lib/careers-emails", () => ({ sendAcceptanceConfirmation: mocks.email }))
vi.mock("@/lib/careers-notify", () => ({ notifyOfferAccepted: vi.fn() }))

const token = "a".repeat(48)
const offer = {
  id: "application", name: "Intern", email: " INTERN@example.test ", offerRef: "FOSSAP/INT/2026/0001",
  status: "offered", offerAcceptedAt: null, offerIssuedAt: new Date("2026-12-01T00:00:00.000Z"),
  startDate: new Date(), endDate: null, updatedAt: new Date(),
  CareerOpening: { title: "Development Intern", type: "internship", department: "Engineering" },
}
const accept = (offerIssuedAt: string | null = offer.offerIssuedAt.toISOString()) => POST(
  new NextRequest("http://localhost/accept", { method: "POST", body: JSON.stringify({ offerIssuedAt }) }),
  { params: { token } },
)

beforeEach(() => {
  vi.resetAllMocks()
  mocks.find.mockResolvedValue(offer)
  mocks.claim.mockResolvedValue({ count: 1 })
})

describe("internship offer acceptance", () => {
  it("rejects acceptance from an earlier version of the letter", async () => {
    expect((await accept("2026-11-30T12:00:00.000Z")).status).toBe(409)
    expect(mocks.claim).not.toHaveBeenCalled()
    expect(mocks.upsert).not.toHaveBeenCalled()
  })

  it("accepts a matching legacy letter without an issue timestamp", async () => {
    mocks.find.mockResolvedValue({ ...offer, offerIssuedAt: null })
    expect((await accept(null)).status).toBe(200)
  })

  it("creates a roster record and normalizes the member email", async () => {
    expect((await accept()).status).toBe(200)
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { applicationId: offer.id },
      create: expect.objectContaining({ email: "intern@example.test", title: offer.CareerOpening.title, department: "Engineering" }),
    }))
    expect(mocks.email).toHaveBeenCalledTimes(1)
  })

  it("makes a concurrent repeat acceptance a no-op", async () => {
    mocks.claim.mockResolvedValue({ count: 0 })
    mocks.find.mockResolvedValueOnce(offer).mockResolvedValueOnce({ ...offer, status: "accepted", offerAcceptedAt: new Date() })
    expect(await (await accept()).json()).toEqual({ success: true, alreadyAccepted: true })
    expect(mocks.upsert).not.toHaveBeenCalled()
    expect(mocks.email).not.toHaveBeenCalled()
  })

  it("keeps a job acceptance out of the internship roster", async () => {
    mocks.find.mockResolvedValue({ ...offer, CareerOpening: { ...offer.CareerOpening, type: "job" } })
    expect((await accept()).status).toBe(200)
    expect(mocks.upsert).not.toHaveBeenCalled()
  })
})
