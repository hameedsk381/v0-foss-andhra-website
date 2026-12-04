import { describe, expect, it } from "vitest"
import { internshipReminderCandidates } from "./internship-reminder-policy"

const date = (value: string) => new Date(value)
const placement = {
  startDate: date("2026-11-20"),
  endDate: null,
  attendance: [],
  activities: [],
  checkIns: [],
}
const kinds = (now: string, overrides = {}, holiday = false) =>
  internshipReminderCandidates({ ...placement, ...overrides }, new Date(now), holiday).map(({ kind }) => kind)

describe("internship reminders in IST", () => {
  it("only asks for a weekday clock-in after noon, and honors holidays and pending corrections", () => {
    const atNoon = "2026-12-04T06:30:00Z"
    expect(kinds("2026-12-04T06:29:00Z")).toEqual([])
    expect(kinds(atNoon)).toEqual(["clock_in"])
    expect(kinds(atNoon, {}, true)).toEqual([])
    expect(kinds("2026-12-05T06:30:00Z")).toEqual([])
    expect(kinds(atNoon, { attendance: [{ date: date("2026-12-04"), clockIn: null, clockOut: null, correction: "pending" }] })).toEqual([])
  })

  it("checks clock-out for anyone who worked, and does not flag an already logged daily report", () => {
    const saturday = date("2026-12-05")
    const attendance = [{ date: saturday, clockIn: date("2026-12-05T04:00:00Z"), clockOut: null, correction: null }]
    expect(kinds("2026-12-05T13:30:00Z", { attendance })).toEqual(["clock_out"])
    expect(kinds("2026-12-05T14:30:00Z", { attendance })).toEqual(["clock_out", "daily_report"])
    expect(kinds("2026-12-05T14:30:00Z", { attendance, activities: [{ activityDate: saturday }] })).toEqual(["clock_out"])
  })

  it("covers the final placement week and follows up once the report is overdue", () => {
    const ended = { endDate: date("2026-12-04") }
    expect(kinds("2026-12-06T12:30:00Z", ended)).toEqual(["weekly_report"])
    expect(kinds("2026-12-07T04:30:00Z", ended)).toEqual(["missed_weekly_report"])
    expect(kinds("2026-12-07T04:30:00Z", { ...ended, checkIns: [{ weekStart: date("2026-11-30") }] })).toEqual([])
    expect(kinds("2026-12-07T04:30:00Z", { startDate: date("2026-12-07") })).toEqual([])
  })
})
