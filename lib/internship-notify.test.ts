import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { notifyInternshipChannel, notifyInternshipPerson } from "./internship-notify"

const mocks = vi.hoisted(() => ({ send: vi.fn(), push: vi.fn(), create: vi.fn(), recent: vi.fn(), placements: vi.fn(), members: vi.fn(), member: vi.fn() }))
vi.mock("@/lib/email", () => ({ sendEmail: mocks.send }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/push-notifications", () => ({ sendPushToUser: mocks.push }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    internship: { findMany: mocks.placements },
    member: { findMany: mocks.members, findFirst: mocks.member },
    notification: { create: mocks.create, findMany: mocks.recent },
  },
}))

const channel = { id: "team", name: "automation", domain: "Automation", kind: "channel", isPublic: false, archived: false }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.placements.mockResolvedValue([{ email: "intern@example.test" }])
  mocks.members.mockResolvedValue([{ id: "intern", email: "intern@example.test" }])
  mocks.recent.mockResolvedValue([])
})
afterEach(() => vi.unstubAllEnvs())

it("sends a generic push alert linked to the signed-in workspace", async () => {
  vi.stubEnv("VAPID_PUBLIC_KEY", "configured")
  vi.stubEnv("VAPID_PRIVATE_KEY", "configured")
  mocks.member.mockResolvedValue({ id: "intern", status: "active", emailVerified: new Date() })
  const link = "/member/internships?focus=reports-internship"
  await notifyInternshipPerson("intern@example.test", {
    type: "internship_feedback", title: "Feedback", message: "Review your report.", link,
  })
  expect(mocks.push).toHaveBeenCalledWith("intern", expect.objectContaining({
    title: "FOSS Andhra Internships", message: "You have a new internship update.", url: link,
  }))
})

it("emails internship announcements and creates a portal notification even during chat cooldown", async () => {
  mocks.recent.mockResolvedValue([{ userId: "intern" }])
  await notifyInternshipChannel(channel)
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
    to: "intern@example.test", subject: "Internship announcement in #automation",
  }))
  expect(mocks.create).toHaveBeenCalledWith({ data: expect.objectContaining({
    userId: "intern", link: "/member/chat?channel=team",
  }) })
  expect(mocks.recent).not.toHaveBeenCalled()
})

it("skips public chats and suppresses repeated chat emails while saving portal notifications", async () => {
  await notifyInternshipChannel({ ...channel, isPublic: true }, "sender")
  expect(mocks.members).not.toHaveBeenCalled()
  mocks.recent.mockResolvedValue([{ userId: "intern" }])
  await notifyInternshipChannel(channel, "sender")
  expect(mocks.members).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ id: { not: "sender" }, emailVerified: { not: null } }),
  }))
  expect(mocks.send).not.toHaveBeenCalled()
  expect(mocks.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "internship_chat_activity" }) })
})

it("escapes notification text in email and leaves portal notifications available on SMTP failure", async () => {
  mocks.member.mockResolvedValue({ id: "intern", status: "active", emailVerified: new Date() })
  mocks.send.mockRejectedValue(new Error("SMTP unavailable"))
  const notice = { type: "internship_feedback", title: "Feedback", message: "Review <notes>", link: "/member/internships" }
  await expect(notifyInternshipPerson("intern@example.test", notice)).resolves.toBeUndefined()
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ html: expect.stringContaining("Review &lt;notes&gt;") }))
  expect(mocks.create).toHaveBeenCalledWith({ data: { userId: "intern", ...notice } })
})

it("keeps routine activity in the portal without email or push", async () => {
  mocks.member.mockResolvedValue({ id: "mentor", status: "active", emailVerified: new Date() })
  const notice = {
    type: "internship_activity",
    title: "New activity",
    message: "Review the activity log.",
    link: "/member/internships/mentor?focus=activity-placement",
  }
  await notifyInternshipPerson("mentor@example.test", notice)
  expect(mocks.create).toHaveBeenCalledWith({ data: { userId: "mentor", ...notice } })
  expect(mocks.send).not.toHaveBeenCalled()
  expect(mocks.push).not.toHaveBeenCalled()
})
