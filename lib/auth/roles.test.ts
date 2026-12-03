import { expect, it } from "vitest"
import { adminHome, adminRole, canAccessAdminPath, canDeleteAdminRecords, canManageHr, canManageInternships } from "./roles"

it("restricts HR to staff operations and keeps it separate from editorial and internship access", () => {
  expect(adminRole("HR")).toBe("hr")
  expect(adminHome("hr")).toBe("/admin/hr")
  expect(canAccessAdminPath("hr", "/admin/hr/attendance-report")).toBe(true)
  expect(canAccessAdminPath("hr", "/admin/hr-other")).toBe(false)
  expect(canAccessAdminPath("hr", "/api/admin/members")).toBe(false)
  expect(canManageHr("editor")).toBe(false)
  expect(canManageHr("internship_manager")).toBe(false)
})

it("limits internship managers to internship operations", () => {
  expect(adminHome("internship_manager")).toBe("/admin/internships")
  expect(canAccessAdminPath("internship_manager", "/admin/internships/projects")).toBe(true)
  expect(canAccessAdminPath("internship_manager", "/api/admin/internships/test")).toBe(true)
  expect(canAccessAdminPath("internship_manager", "/api/admin/internship-projects")).toBe(true)
  expect(canAccessAdminPath("internship_manager", "/admin/careers")).toBe(false)
  expect(canAccessAdminPath("internship_manager", "/api/admin/mentors")).toBe(false)
  expect(canManageInternships("editor")).toBe(false)
})

it("reserves permanent deletion for admins", () => {
  expect(canDeleteAdminRecords("admin")).toBe(true)
  for (const role of ["editor", "viewer", "hr", "internship_manager"]) {
    expect(canDeleteAdminRecords(role)).toBe(false)
  }
})

it("allows Viewers to see aggregate dashboards and editorial pages without private people records", () => {
  expect(canAccessAdminPath("viewer", "/admin")).toBe(true)
  expect(canAccessAdminPath("viewer", "/admin/blog")).toBe(true)
  expect(canAccessAdminPath("viewer", "/api/admin/dashboard")).toBe(true)
  expect(canAccessAdminPath("viewer", "/api/admin/careers/applications")).toBe(false)
  expect(canAccessAdminPath("viewer", "/admin/members")).toBe(false)
  expect(canAccessAdminPath("viewer", "/api/admin/events/event-id/registrations")).toBe(false)
})
