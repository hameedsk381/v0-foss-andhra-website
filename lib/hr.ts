import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { refreshAdminSession } from "@/lib/auth/admin"
import { canManageHr } from "@/lib/auth/roles"

export async function getHrAdmin() {
  const session = await refreshAdminSession(await getServerSession(authOptions))
  return session && canManageHr(session.user.role) ? session.user : null
}

export function workdays(start: Date, end: Date, holidays: Set<string>) {
  let count = 0
  for (const day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6 && !holidays.has(hrDate(day))) count++
  }
  return count
}

export const hrDate = (date: Date) => date.toISOString().slice(0, 10)
export const hrLabel = (value: string) => value.replaceAll("_", " ")

export function staffAccess(today: Date) {
  return { OR: [{ endDate: null }, { endDate: { gte: today } }] }
}
