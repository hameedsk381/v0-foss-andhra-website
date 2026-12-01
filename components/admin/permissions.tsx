"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { AdminRole } from "@/lib/auth/admin"

const AdminRoleContext = createContext<AdminRole>("viewer")

export function AdminPermissions({ role, children }: { role: AdminRole; children: ReactNode }) {
  return <AdminRoleContext.Provider value={role}>{children}</AdminRoleContext.Provider>
}

export function useAdminPermissions() {
  const role = useContext(AdminRoleContext)
  return { canEdit: role === "admin" || role === "editor", canDelete: role === "admin" }
}
