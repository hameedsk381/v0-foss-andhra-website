export type MemberWorkspaces = {
  hasApplications: boolean
  hasInternship: boolean
  isMentor: boolean
  isStaff: boolean
}

export function showsWorkspace(href: string, access: MemberWorkspaces) {
  switch (href) {
    case "/member/applications": return access.hasApplications
    case "/member/internships": return access.hasInternship
    case "/member/internships/mentor": return access.isMentor
    case "/member/hr": return access.isStaff
    default: return true
  }
}
