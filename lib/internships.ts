export const INTERNSHIP_ONBOARDING = {
  reviewedOffer: "Read your offer letter",
  reviewedDates: "Confirm your start and end dates",
  reviewedOffice: "Review your reporting instructions",
} as const

export const INTERNSHIP_TASKS = ["reviewedOffer", "reviewedDates", "reviewedOffice"] as const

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
  application: { status: string } | null
}, today: Date) {
  if (record.completedAt) return "completed"
  if (record.application?.status === "rejected") return "cancelled"
  if (record.startDate > today) return "upcoming"
  if (record.endDate && record.endDate < today) return "ended"
  return "active"
}

export function internshipWeekStart(today: Date) {
  const monday = new Date(today)
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
  return monday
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
