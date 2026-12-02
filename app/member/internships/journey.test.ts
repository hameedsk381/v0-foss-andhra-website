import { NextRequest } from "next/server"
import { afterEach, expect, it, vi } from "vitest"
import { POST as apply } from "@/app/api/careers/apply/route"
import { POST as offerAction } from "@/app/api/admin/careers/applications/[id]/action/route"
import { POST as accept } from "@/app/api/careers/offer/[token]/accept/route"
import { PATCH as manage } from "@/app/api/admin/internships/[id]/route"
import { PATCH as checkIn } from "@/app/api/member/internships/[id]/route"
import { updateOnboardingTask } from "@/app/member/internships/actions"

const mocks = vi.hoisted(() => {
  const email = "intern@example.test"
  const opening = { id: "opening", title: "AI Automation Intern", type: "internship", department: "AI Automation", status: "open", applyDeadline: null }
  const mentor = { id: "mentor", name: "Mentor", email: "mentor@example.test", status: "approved" }
  const session = { user: { id: "admin", role: "admin" } }
  const member = vi.fn()
  const syncChat = vi.fn()
  // A single fixture travels through the real handlers. Persistence, mail and sessions are mocked.
  let application: Record<string, unknown> = {}
  let internship: Record<string, unknown> = {}
  let entry: Record<string, unknown> = {}
  const certificate = vi.fn(async ({ data }: { data: object }) => ({ ...data, id: "certificate" }))
  const db = {
    careerOpening: { findUnique: async () => opening, findFirst: async () => ({ department: "Research" }) },
    member: { findFirst: async () => ({ id: "member" }) },
    mentorProfile: { findFirst: async () => mentor },
    internshipTransfer: { create: vi.fn() },
    certificate: { create: certificate },
    careerApplication: {
      findFirst: async () => null,
      count: async () => 0,
      create: async ({ data }: { data: object }) => application = { ...data, id: "application", status: "new", updatedAt: new Date() },
      findUnique: async () => ({ ...application, CareerOpening: opening }),
      update: async ({ data }: { data: object }) => application = { ...application, ...data, updatedAt: new Date() },
      updateMany: async ({ data }: { data: object }) => {
        if (application.offerAcceptedAt) return { count: 0 }
        application = { ...application, ...data }
        return { count: 1 }
      },
    },
    internship: {
      upsert: async ({ create }: { create: object }) => internship = { ...create, id: "internship" },
      findUnique: async () => ({ ...internship, application, mentor: internship.mentorId === mentor.id ? mentor : null }),
      findFirst: async ({ where }: { where: { email?: string; mentor?: { email: { equals: string } } } }) => {
        if (where.email && internship.email !== where.email) return null
        if (where.mentor && (internship.mentorId !== mentor.id || where.mentor.email.equals !== mentor.email)) return null
        return { ...internship, application, mentor }
      },
      update: async ({ data }: { data: object }) => internship = { ...internship, ...data },
      updateMany: async ({ data }: { data: object }) => {
        internship = { ...internship, ...data }
        return { count: 1 }
      },
    },
    internshipCheckIn: {
      findUnique: async () => entry,
      upsert: async ({ create }: { create: object }) => entry = { ...create, id: "check-in" },
      updateMany: async ({ data }: { data: object }) => {
        entry = { ...entry, ...data }
        return { count: 1 }
      },
    },
  }
  return { db, member, email, mentor, opening, session, certificate, syncChat, getInternship: () => internship, getEntry: () => entry }
})
vi.mock("@/lib/prisma", () => ({ prisma: { ...mocks.db, $transaction: (run: (tx: unknown) => unknown) => run(mocks.db) } }))
vi.mock("@/lib/auth/admin", () => ({ requireAdminSession: async () => ({ session: mocks.session }) }))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: mocks.member }))
vi.mock("@/lib/chat", () => ({ syncInternshipChat: mocks.syncChat }))
vi.mock("@/lib/internship-notify", () => ({ notifyInternshipPerson: vi.fn() }))
vi.mock("@/lib/rate-limit", () => ({ strictRateLimit: { check: vi.fn() }, getRateLimitIdentifier: vi.fn() }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn(), logInfo: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/careers-emails", () => ({
  sendApplicationReceived: vi.fn(), notifyHrNewApplication: vi.fn(), sendInterviewInvite: vi.fn().mockResolvedValue(true),
  sendOfferEmail: vi.fn().mockResolvedValue(true), sendAcceptanceConfirmation: vi.fn(),
}))
vi.mock("@/lib/careers-notify", () => ({
  notifyApplicationReceived: vi.fn(), notifyInterview: vi.fn(), notifyOffer: vi.fn(), notifyOfferAccepted: vi.fn(),
}))

const request = (method: string, body: object) => new NextRequest("http://localhost/test", { method, body: JSON.stringify(body) })
const app = { params: { id: "application" } }
const placement = { params: { id: "internship" } }

afterEach(() => vi.useRealTimers())

it("carries an internship from application and interview through check-in, mentor review and certificate", async () => {
  vi.setSystemTime(new Date("2026-12-01T09:00:00Z"))
  mocks.member.mockResolvedValue({ id: "member", email: mocks.email, name: "Intern Example", active: true })
  expect((await apply(request("POST", { openingId: mocks.opening.id, name: "Intern Example", email: mocks.email, phone: "9876543210" }))).status).toBe(201)
  expect((await offerAction(request("POST", { action: "interview", interviewAt: "2026-12-02T09:00:00.000Z" }), app)).status).toBe(200)
  const issued = await offerAction(request("POST", { action: "offer", startDate: "2026-12-07", endDate: "2026-12-11" }), app)
  expect(issued.status).toBe(200)
  const { data: letter } = await issued.json()
  const revised = await offerAction(request("POST", { action: "offer", startDate: "2026-12-07", endDate: "2026-12-12" }), app)
  expect(revised.status).toBe(200)
  const { data: current } = await revised.json()
  const offer = { params: { token: current.offerToken } }
  expect((await accept(request("POST", { offerIssuedAt: letter.offerIssuedAt }), offer)).status).toBe(409)
  expect((await accept(request("POST", { offerIssuedAt: current.offerIssuedAt }), offer)).status).toBe(200)
  expect(mocks.getInternship()).toMatchObject({ applicationId: "application", email: mocks.email, title: mocks.opening.title })

  expect((await manage(request("PATCH", { action: "mentor", mentorId: mocks.mentor.id }), placement)).status).toBe(200)
  expect((await manage(request("PATCH", { action: "transfer", department: "Research" }), placement)).status).toBe(200)
  expect(mocks.getInternship()).toMatchObject({ department: "Research", title: mocks.opening.title })
  expect(mocks.syncChat).toHaveBeenCalledTimes(2)

  const task = new FormData()
  task.set("id", "internship")
  task.set("task", "reviewedOffer")
  task.set("done", "true")
  await updateOnboardingTask(task)
  expect(mocks.getInternship()).toMatchObject({ reviewedOffer: true })

  vi.setSystemTime(new Date("2026-12-08T09:00:00Z"))
  expect((await checkIn(request("PATCH", {
    action: "check-in", weekStart: "2026-12-07", workDone: "Built an automation", nextSteps: "Add tests", blockers: "",
  }), placement)).status).toBe(200)
  const feedback = request("PATCH", { action: "feedback", checkInId: "check-in", feedback: "Ready for review" })
  expect((await checkIn(feedback.clone(), placement)).status).toBe(404)
  mocks.member.mockResolvedValue({ id: "mentor-member", email: mocks.mentor.email, name: mocks.mentor.name, active: true })
  expect((await checkIn(feedback, placement)).status).toBe(200)
  expect(mocks.getEntry()).toMatchObject({ feedbackBy: mocks.mentor.name, feedback: "Ready for review" })
  expect((await checkIn(request("PATCH", { action: "recommend", recommended: true }), placement)).status).toBe(200)
  expect((await manage(request("PATCH", { action: "complete" }), placement)).status).toBe(409)

  vi.setSystemTime(new Date("2026-12-12T09:00:00Z"))
  expect((await manage(request("PATCH", { action: "complete" }), placement)).status).toBe(200)
  expect((await manage(request("PATCH", { action: "complete" }), placement)).status).toBe(200)
  expect(mocks.certificate).toHaveBeenCalledTimes(1)
  expect(mocks.certificate).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ type: "internship", email: mocks.email, code: expect.stringMatching(/^FOSSAP-CERT-/) }),
  }))
  expect(mocks.getInternship()).toMatchObject({ certificateId: "certificate", completedAt: expect.any(Date) })
})
