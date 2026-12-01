import { beforeEach, describe, expect, it, vi } from "vitest"
import { updateOnboardingTask } from "./actions"

const mocks = vi.hoisted(() => ({ member: vi.fn(), update: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: mocks.member }))
vi.mock("@/lib/prisma", () => ({ prisma: { internship: { updateMany: mocks.update } } }))

const form = (task: string) => {
  const data = new FormData()
  data.set("id", "internship")
  data.set("task", task)
  data.set("done", "true")
  return data
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.member.mockResolvedValue({ email: " INTERN@example.test " })
})

describe("internship onboarding", () => {
  it("only updates the selected task on the member's own internship", async () => {
    await updateOnboardingTask(form("reviewedOffer"))
    expect(mocks.update).toHaveBeenCalledWith({
      where: {
        id: "internship", email: "intern@example.test", completedAt: null, cancelledAt: null,
        OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }],
      },
      data: { reviewedOffer: true },
    })
  })

  it("rejects fields outside the checklist", async () => {
    await updateOnboardingTask(form("department"))
    expect(mocks.update).not.toHaveBeenCalled()
  })
})
