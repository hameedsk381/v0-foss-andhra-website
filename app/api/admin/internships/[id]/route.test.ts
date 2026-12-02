import { describe, expect, it, vi, beforeEach } from "vitest"
import { PATCH } from "./route"

const mocks = vi.hoisted(() => ({
  session: vi.fn(), internship: vi.fn(), destination: vi.fn(), update: vi.fn(),
  transfer: vi.fn(), member: vi.fn(), sync: vi.fn(), mentor: vi.fn(), certificate: vi.fn(),
}))
const tx = {
  internship: { findUnique: mocks.internship, update: mocks.update },
  careerOpening: { findFirst: mocks.destination },
  internshipTransfer: { create: mocks.transfer },
  member: { findFirst: mocks.member },
  mentorProfile: { findFirst: mocks.mentor },
  certificate: { create: mocks.certificate },
}
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: (run: (client: unknown) => unknown) => run(tx) } }))
vi.mock("@/lib/auth/admin", () => ({ requireAdminSession: mocks.session }))
vi.mock("@/lib/chat", () => ({ syncInternshipChat: mocks.sync }))
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }))
vi.mock("@/lib/internship-notify", () => ({ notifyInternshipPerson: vi.fn() }))

const record = { id: "internship", email: "intern@example.test", department: "Design", startDate: new Date("2020-01-01"), endDate: null, application: null }

const patch = (body: object) => PATCH(new Request("http://localhost/internships/internship", {
  method: "PATCH", body: JSON.stringify(body),
}), { params: { id: record.id } })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.session.mockResolvedValue({ session: { user: { id: "admin", role: "admin" } } })
  mocks.internship.mockResolvedValue(record)
})

describe("internship management", () => {
  it("records a transfer and reconciles the intern's chat access", async () => {
    mocks.destination.mockResolvedValue({ department: "Engineering" })
    mocks.member.mockResolvedValue({ id: "member" })
    expect((await patch({ action: "transfer", department: "engineering" })).status).toBe(200)
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: record.id }, data: { department: "Engineering", recommendedAt: null } })
    expect(mocks.transfer).toHaveBeenCalledWith({
      data: { internshipId: record.id, fromDepartment: "Design", toDepartment: "Engineering", changedById: "admin" },
    })
    expect(mocks.sync).toHaveBeenCalledWith(tx, "member", record.email)
  })

  it("requires an approved mentor", async () => {
    mocks.mentor.mockResolvedValue(null)
    expect((await patch({ action: "mentor", mentorId: "mentor" })).status).toBe(400)
    expect(mocks.update).not.toHaveBeenCalled()
    mocks.mentor.mockResolvedValue({ id: "mentor" })
    expect((await patch({ action: "mentor", mentorId: "mentor" })).status).toBe(200)
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: record.id }, data: { mentorId: "mentor", recommendedAt: null } })
  })

  it("blocks changes to ended internships", async () => {
    mocks.internship.mockResolvedValue({ ...record, endDate: new Date("2020-02-01") })
    expect((await patch({ action: "transfer", department: "engineering" })).status).toBe(409)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it("issues a certificate after the assigned mentor recommends completion", async () => {
    const approved = {
      ...record, name: "Intern", title: "Engineering Intern", endDate: new Date("2020-03-01"),
      recommendedAt: new Date("2020-03-01"), mentor: { status: "approved" },
    }
    mocks.internship.mockResolvedValue(approved)
    mocks.certificate.mockResolvedValue({ id: "certificate" })
    expect((await patch({ action: "complete" })).status).toBe(200)
    expect(mocks.certificate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ code: expect.stringMatching(/^FOSSAP-CERT-[A-F0-9]{8}$/), email: record.email, program: approved.title, type: "internship" }),
    }))
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { completedAt: expect.any(Date), certificateId: "certificate" },
    }))
    mocks.internship.mockResolvedValue({ ...approved, completedAt: new Date() })
    expect((await patch({ action: "complete" })).status).toBe(200)
    expect(mocks.certificate).toHaveBeenCalledTimes(1)
  })

  it("blocks certificate issuance without a mentor recommendation or the admin role", async () => {
    expect((await patch({ action: "complete" })).status).toBe(409)
    mocks.session.mockResolvedValue({ session: { user: { id: "editor", role: "editor" } } })
    expect((await patch({ action: "complete" })).status).toBe(403)
    expect(mocks.certificate).not.toHaveBeenCalled()
  })
})
