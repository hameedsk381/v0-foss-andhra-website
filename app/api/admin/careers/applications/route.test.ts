import { NextRequest } from "next/server"
import { expect, it, vi } from "vitest"
import { GET } from "./route"

const mocks = vi.hoisted(() => ({
  role: "viewer",
  find: vi.fn(async ({ omit }: { omit: { offerToken: boolean } }) => [
    { id: "application", offerRef: "REF", ...(omit.offerToken ? {} : { offerToken: "private-offer-token" }) },
  ]),
}))
vi.mock("@/lib/auth/admin", () => ({ requireAdminSession: async () => ({ session: { user: { role: mocks.role } } }) }))
vi.mock("@/lib/prisma", () => ({ prisma: { careerApplication: { findMany: mocks.find } } }))

it("omits acceptance tokens for viewers while retaining offer status information", async () => {
  mocks.role = "viewer"
  const response = await GET(new NextRequest("http://localhost/api/admin/careers/applications"))
  expect((await response.json()).data).toEqual([{ id: "application", offerRef: "REF" }])
  expect(mocks.find).toHaveBeenCalledWith(expect.objectContaining({ omit: { offerToken: true } }))
})

it("continues to supply the offer link data to editors", async () => {
  mocks.role = "editor"
  const response = await GET(new NextRequest("http://localhost/api/admin/careers/applications"))
  expect((await response.json()).data[0].offerToken).toBe("private-offer-token")
})
