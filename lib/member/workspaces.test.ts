import { expect, it } from "vitest"
import { showsWorkspace } from "./workspaces"

const ordinary = { hasApplications: false, hasInternship: false, isMentor: false, isStaff: false }

it("shows ordinary members only general destinations", () => {
  for (const href of ["/member/applications", "/member/internships", "/member/internships/mentor", "/member/hr"]) {
    expect(showsWorkspace(href, ordinary)).toBe(false)
  }
  expect(showsWorkspace("/member/profile", ordinary)).toBe(true)
})

it("keeps an approved mentor’s workspace separate from their own placements", () => {
  const mentor = { ...ordinary, isMentor: true }
  expect(showsWorkspace("/member/internships/mentor", mentor)).toBe(true)
  expect(showsWorkspace("/member/internships", mentor)).toBe(false)
  expect(showsWorkspace("/member/internships", { ...mentor, hasInternship: true })).toBe(true)
})

it("shows application and staff destinations independently", () => {
  const applicant = { ...ordinary, hasApplications: true }
  expect(showsWorkspace("/member/applications", applicant)).toBe(true)
  expect(showsWorkspace("/member/hr", applicant)).toBe(false)
  expect(showsWorkspace("/member/hr", { ...applicant, isStaff: true })).toBe(true)
})
