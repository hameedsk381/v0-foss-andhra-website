import { afterEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"

const mocks = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock("@/lib/internship-reminders", () => ({ sendInternshipReminders: mocks.run }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

it("only accepts the configured scheduler secret in the request header", async () => {
  vi.stubEnv("CRON_SECRET", "test-scheduler-secret")
  const url = "http://localhost/api/cron/internship-reminders"
  expect((await POST(new NextRequest(url + "?secret=test-scheduler-secret", { method: "POST" }))).status).toBe(401)
  expect(mocks.run).not.toHaveBeenCalled()
  mocks.run.mockResolvedValue({ candidates: 1, portal: 1, email: 1, failed: 0 })
  const response = await POST(new NextRequest(url, { method: "POST", headers: { "x-cron-secret": "test-scheduler-secret" } }))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ success: true, portal: 1, email: 1 })
})
