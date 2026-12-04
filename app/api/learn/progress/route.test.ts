import { beforeEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"

const mocks = vi.hoisted(() => ({ member: vi.fn(), lesson: vi.fn(), upsert: vi.fn() }))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: mocks.member }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    learningLesson: { findUnique: mocks.lesson },
    learningProgress: { upsert: mocks.upsert },
  },
}))

const complete = () => POST(new NextRequest("http://localhost/api/learn/progress", {
  method: "POST", body: JSON.stringify({ lessonId: "git-first-commit", completed: true }),
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.member.mockResolvedValue({ id: "member" })
})

it("does not save progress on a published lesson in a draft course", async () => {
  mocks.lesson.mockResolvedValue({ status: "published", LearningTrack: { status: "draft" } })
  expect((await complete()).status).toBe(404)
  expect(mocks.upsert).not.toHaveBeenCalled()
})

it("saves progress on a published lesson in a published course", async () => {
  mocks.lesson.mockResolvedValue({ status: "published", LearningTrack: { status: "published" } })
  expect((await complete()).status).toBe(200)
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
    create: { memberId: "member", lessonId: "git-first-commit" },
  }))
})
