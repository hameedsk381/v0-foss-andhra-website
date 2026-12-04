import { internshipToday, internshipWeekStart } from "@/lib/internships"

export const INTERNSHIP_REMINDER_TIMES = {
  clockIn: "12:00",
  clockOut: "19:00",
  dailyReport: "20:00",
  weeklyReport: "18:00",
  missedWeeklyReport: "10:00",
} as const

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
})
const dateLabel = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC", day: "numeric", month: "short",
})

const daysFrom = (date: Date, days: number) => new Date(date.getTime() + days * 86400000)
const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime()

export function internshipReminderWindow(now: Date) {
  const today = internshipToday(now)
  const weekStart = internshipWeekStart(today)
  return { today, weekStart, previousWeek: daysFrom(weekStart, -7) }
}

export function placementOverlapsWeek(placement: { startDate: Date; endDate: Date | null }, week: Date) {
  return placement.startDate <= daysFrom(week, 6) && (!placement.endDate || placement.endDate >= week)
}

export function internshipLateCheckInWeek(today: Date) {
  return today.getUTCDay() === 1 ? daysFrom(internshipWeekStart(today), -7) : null
}

type Candidate = {
  kind: "clock_in" | "clock_out" | "daily_report" | "weekly_report" | "missed_weekly_report"
  period: Date
  section: "attendance" | "activity" | "reports" | "late-report"
  title: string
  message: string
}

type Placement = {
  startDate: Date
  endDate: Date | null
  attendance: { date: Date; clockIn: Date | null; clockOut: Date | null; correction: string | null }[]
  activities: { activityDate: Date }[]
  checkIns: { weekStart: Date }[]
}

export function internshipReminderCandidates(record: Placement, now: Date, isHoliday: boolean): Candidate[] {
  const { today, weekStart, previousWeek } = internshipReminderWindow(now)
  const weekday = today.getUTCDay()
  const time = clock.format(now)
  const times = INTERNSHIP_REMINDER_TIMES
  const reminders: Candidate[] = []
  const active = record.startDate <= today && (!record.endDate || record.endDate >= today)
  const workday = weekday >= 1 && weekday <= 5 && !isHoliday
  const punch = record.attendance.find((entry) => sameDay(entry.date, today))

  if (active && punch?.correction !== "pending") {
    if (workday && !punch?.clockIn && !punch?.clockOut && time >= times.clockIn && time < times.clockOut) {
      reminders.push({ kind: "clock_in", period: today, section: "attendance", title: "Internship clock-in is missing",
        message: "There is no clock-in recorded for today. If you’re working today, open Attendance to clock in." })
    }
    if (punch?.clockIn && !punch.clockOut && time >= times.clockOut) {
      reminders.push({ kind: "clock_out", period: today, section: "attendance", title: "Internship clock-out is missing",
        message: "You clocked in today and haven’t clocked out. Open Attendance when you finish, or request a correction if a time was missed." })
    }
  }

  if (active && (workday || punch?.clockIn) && time >= times.dailyReport &&
      !record.activities.some((entry) => sameDay(entry.activityDate, today))) {
    reminders.push({ kind: "daily_report", period: today, section: "activity", title: "Today’s internship activity is missing",
      message: "Open Weekly activity to record what you worked on, the outcome, and any evidence. You can edit this entry through Sunday IST." })
  }

  const windows = [
    { due: weekday === 0 && time >= times.weeklyReport, week: weekStart, afterDeadline: false },
    { due: weekday === 1 && time >= times.missedWeeklyReport, week: previousWeek, afterDeadline: true },
  ]
  for (const { due, week, afterDeadline } of windows) {
    if (!due || !placementOverlapsWeek(record, week) || record.checkIns.some((entry) => sameDay(entry.weekStart, week))) continue
    reminders.push({
      kind: afterDeadline ? "missed_weekly_report" : "weekly_report",
      period: week,
      section: afterDeadline ? "late-report" : "reports",
      title: afterDeadline ? "Last week’s internship check-in was missed" : "Your weekly internship check-in is due tonight",
      message: afterDeadline
        ? `The check-in for the week of ${dateLabel.format(week)} is overdue. Submit it from My internships before Tuesday begins in IST.`
        : "Open Weekly check-ins and submit your work, next steps, and any blockers before Monday begins in IST.",
    })
  }

  return reminders
}
