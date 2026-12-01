import type { Prisma } from "@prisma/client"
import { expect, it, vi } from "vitest"
import { syncInternshipChat } from "./chat"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/member/session", () => ({ getCurrentMember: vi.fn() }))

it("moves internship chat access while retaining explicit access and other placements", async () => {
  const tx = {
    internship: { findMany: vi.fn().mockResolvedValue([{ department: "Engineering" }, { department: "Research" }]) },
    chatChannel: { findMany: vi.fn().mockResolvedValueOnce([{ id: "new" }]).mockResolvedValueOnce([{ id: "other" }]) },
    chatMember: {
      findMany: vi.fn().mockResolvedValue([
        { channelId: "old", role: "internship-auto" },
        { channelId: "other", role: "internship-auto" },
        { channelId: "manual", role: "member" },
      ]),
      deleteMany: vi.fn(), updateMany: vi.fn(), createMany: vi.fn(),
    },
  }
  await syncInternshipChat(tx as unknown as Prisma.TransactionClient, "member", "intern@example.test")

  expect(tx.chatMember.deleteMany).toHaveBeenCalledWith({
    where: { memberId: "member", role: "internship-auto", channelId: { in: ["old"] } },
  })
  expect(tx.chatMember.createMany).toHaveBeenCalledWith({
    data: [{ channelId: "new", memberId: "member", role: "internship-auto" }], skipDuplicates: true,
  })
  expect(tx.chatMember.updateMany).not.toHaveBeenCalled()
})
