export const adminRoles = ["admin", "editor", "viewer", "hr", "internship_manager"] as const
export type AdminRole = (typeof adminRoles)[number]

export function adminRole(value: unknown): AdminRole | null {
  const role = typeof value === "string" ? value.toLowerCase() as AdminRole : null
  return role && adminRoles.includes(role) ? role : null
}

export const canDeleteAdminRecords = (role: unknown) => adminRole(role) === "admin"
export const canManageHr = (role: unknown) => ["admin", "hr"].includes(adminRole(role) ?? "")
export const canManageInternships = (role: unknown) => ["admin", "internship_manager"].includes(adminRole(role) ?? "")
export const canReadPeopleRecords = (role: unknown) => ["admin", "editor"].includes(adminRole(role) ?? "")
export const adminHome = (role: unknown) => role === "hr" ? "/admin/hr" : role === "internship_manager" ? "/admin/internships" : "/admin"

export function canAccessAdminPath(role: AdminRole, path: string) {
  const inPath = (root: string) => path === root || path.startsWith(root + "/")
  if (inPath("/admin/hr")) return canManageHr(role)
  if (inPath("/admin/settings") || inPath("/admin/notifications/push")) return role === "admin"
  if (role === "hr") return false
  if (role === "internship_manager") {
    return ["/admin/internships", "/api/admin/internships", "/api/admin/internship-projects"].some(inPath)
  }
  if (role === "viewer") {
    const privateAreas = ["members", "careers", "internships", "internship-projects", "chat", "mentors", "mentor-requests",
      "certificates", "donations", "sponsors", "volunteers", "inquiries", "newsletter/subscribers", "blog/comments", "payment-logs"]
    if (privateAreas.some((area) => inPath(`/admin/${area}`) || inPath(`/api/admin/${area}`))) return false
    if (/^\/(?:api\/)?admin\/events\/[^/]+\/(registrations|attendees|orders|check-in|export)(?:\/|$)/.test(path)) return false
    if (/^\/(?:api\/)?admin\/hackathons\/[^/]+\/teams(?:\/|$)/.test(path)) return false
  }
  return true
}
