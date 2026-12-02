import type { Prisma } from "@prisma/client"

export const INTERNSHIP_ONBOARDING = {
  reviewedOffer: "Read your offer letter",
  reviewedDates: "Confirm your start and end dates",
  reviewedOffice: "Review your reporting instructions",
} as const

export const INTERNSHIP_TASKS = ["reviewedOffer", "reviewedDates", "reviewedOffice"] as const
export const ACTIVITY_PAGE_SIZE = 14

export const INTERNSHIP_STATUS_LABELS = {
  upcoming: "Upcoming",
  active: "In progress",
  ended: "Dates ended",
  cancelled: "Cancelled",
  completed: "Completed",
} as const

export function internshipToday(now = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now)
  return new Date(`${date}T00:00:00.000Z`)
}

export function internshipStatus(record: {
  startDate: Date
  endDate: Date | null
  completedAt?: Date | null
  cancelledAt?: Date | null
  application: { status: string } | null
}, today: Date) {
  if (record.completedAt) return "completed"
  if (record.cancelledAt || record.application?.status === "rejected") return "cancelled"
  if (record.startDate > today) return "upcoming"
  if (record.endDate && record.endDate < today) return "ended"
  return "active"
}

export function internshipWeekStart(today: Date) {
  const monday = new Date(today)
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
  return monday
}

export function internshipChatPlacement(): Prisma.InternshipWhereInput {
  return {
    completedAt: null,
    cancelledAt: null,
    AND: [
      { OR: [{ endDate: null }, { endDate: { gte: internshipToday() } }] },
      { OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }] },
    ],
  }
}

export function internshipActivityWindow(record: {
  startDate: Date
  endDate: Date | null
  completedAt?: Date | null
  cancelledAt?: Date | null
  application: { status: string } | null
}, today: Date) {
  const status = internshipStatus(record, today)
  if (status === "completed" || status === "cancelled" || status === "upcoming") return null
  const weekStart = internshipWeekStart(today)
  const firstDate = record.startDate > weekStart ? record.startDate : weekStart
  const lastDate = record.endDate && record.endDate < today ? record.endDate : today
  return firstDate <= lastDate ? { firstDate, lastDate } : null
}

export function internshipActivitySummary(entry: {
  activityDate: Date
  workDone: string
  outcome: string
  minutes: number
  evidenceUrl: string | null
  taskId?: string | null
  task?: { title: string } | null
}) {
  return {
    date: entry.activityDate.toISOString().slice(0, 10),
    workDone: entry.workDone, outcome: entry.outcome,
    minutes: entry.minutes, evidenceUrl: entry.evidenceUrl,
    ...(entry.taskId ? { taskId: entry.taskId, taskTitle: entry.task?.title } : {}),
  }
}

export function internshipCheckInSummary(entry: {
  id: string
  weekStart: Date
  workDone: string
  nextSteps: string
  blockers: string | null
  feedback: string | null
  feedbackBy: string | null
}) {
  const week = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric",
  }).format(entry.weekStart)
  return {
    id: entry.id, week, workDone: entry.workDone, nextSteps: entry.nextSteps,
    blockers: entry.blockers, feedback: entry.feedback, feedbackBy: entry.feedbackBy,
  }
}
