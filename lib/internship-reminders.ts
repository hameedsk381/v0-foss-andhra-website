import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { sendInternshipNoticeEmail } from "@/lib/internship-notify"
import { logError } from "@/lib/logger"
import { sendPushToUser } from "@/lib/push-notifications"
import { internshipReminderCandidates, internshipReminderWindow } from "@/lib/internship-reminder-policy"

const leaseMs = 20 * 60 * 1000
type Reminder = ReturnType<typeof internshipReminderCandidates>[number]

const actionLabels = {
  attendance: "Open attendance",
  activity: "Open weekly activity",
  reports: "Open weekly check-ins",
  "late-report": "Open late weekly check-in",
}

function reminderQuery(at: Date) {
  const { today, weekStart, previousWeek } = internshipReminderWindow(at)
  return {
    where: {
      startDate: { lte: today },
      completedAt: null,
      cancelledAt: null,
      AND: [
        { OR: [{ endDate: null }, { endDate: { gte: previousWeek } }] },
        { OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }] },
      ],
    },
    select: {
      id: true, email: true, startDate: true, endDate: true,
      attendance: { where: { date: today }, select: { date: true, clockIn: true, clockOut: true, correction: true } },
      activities: { where: { activityDate: today }, select: { activityDate: true } },
      checkIns: { where: { weekStart: { in: [weekStart, previousWeek] } }, select: { weekStart: true } },
    },
  } satisfies Prisma.InternshipFindManyArgs
}

async function sendReminder(internshipId: string, email: string, userId: string | undefined, reminder: Reminder, at: Date, isHoliday: boolean) {
  const key = { internshipId, kind: reminder.kind, period: reminder.period }
  const where = { internshipId_kind_period: key }
  const now = new Date()
  const leaseUntil = new Date(now.getTime() + leaseMs)
  const link = `/member/internships?${new URLSearchParams({ focus: `${reminder.section}-${internshipId}` })}`
  const notice = { type: `internship_reminder_${reminder.kind}`, title: reminder.title, message: reminder.message, link }
  const { portal, emailClaim } = await prisma.$transaction(async (tx) => {
    // A punch or report may have arrived after the batch was read.
    const query = reminderQuery(at)
    const placement = await tx.internship.findFirst({ ...query, where: { ...query.where, id: internshipId } })
    if (!placement || !internshipReminderCandidates(placement, at, isHoliday).some(({ kind }) => kind === reminder.kind)) {
      return { portal: false, emailClaim: false }
    }

    await tx.internshipReminder.createMany({ data: [key], skipDuplicates: true })
    let portal = false
    if (userId) {
      const claim = await tx.internshipReminder.updateMany({ where: { ...key, portalCreatedAt: null }, data: { portalCreatedAt: now } })
      if (claim.count) {
        await tx.notification.create({ data: { userId, ...notice } })
        portal = true
      }
    }
    const claim = await tx.internshipReminder.updateMany({
      where: { ...key, emailSentAt: null, OR: [{ emailLeaseUntil: null }, { emailLeaseUntil: { lte: now } }] },
      data: { emailLeaseUntil: leaseUntil },
    })
    return { portal, emailClaim: Boolean(claim.count) }
  })

  const sendMail = async () => {
    if (!emailClaim) return false
    try {
      await sendInternshipNoticeEmail(email, notice, actionLabels[reminder.section])
    } catch (error) {
      await prisma.internshipReminder.updateMany({
        where: { ...key, emailLeaseUntil: leaseUntil, emailSentAt: null },
        data: { emailLeaseUntil: null },
      })
      throw error
    }
    await prisma.internshipReminder.update({ where, data: { emailSentAt: new Date(), emailLeaseUntil: null } })
    return true
  }
  const push = portal && userId && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? sendPushToUser(userId, {
        title: "FOSS Andhra Internships", message: "You have an internship reminder.",
        url: link, type: notice.type, icon: "/android-chrome-192x192.png", badge: "/android-chrome-192x192.png",
      }).catch((error) => logError(error as Error, { context: "internship_reminder_push", kind: reminder.kind }))
    : undefined
  const [mail] = await Promise.allSettled([sendMail(), push])
  if (mail.status === "rejected") {
    logError(mail.reason as Error, { context: "internship_reminder_email", kind: reminder.kind })
    return { portal, emailSent: false, failed: true }
  }
  return { portal, emailSent: mail.value, failed: false }
}

export async function sendInternshipReminders(now = new Date()) {
  const { today } = internshipReminderWindow(now)
  const [placements, holiday] = await Promise.all([
    prisma.internship.findMany(reminderQuery(now)),
    prisma.hrHoliday.findUnique({ where: { date: today }, select: { date: true } }),
  ])

  const candidates = placements.flatMap((placement) =>
    internshipReminderCandidates(placement, now, Boolean(holiday)).map((reminder) => ({
      id: placement.id, email: placement.email.trim(), reminder,
    })).filter(({ email }) => email),
  )
  if (!candidates.length) return { candidates: 0, portal: 0, email: 0, failed: 0 }

  const emails = [...new Set(candidates.map(({ email }) => email.toLowerCase()))]
  const members = await prisma.member.findMany({
    where: { email: { in: emails, mode: "insensitive" } },
    select: { id: true, email: true, status: true, emailVerified: true },
  })
  const byEmail = new Map(members.map((member) => [member.email.toLowerCase(), member]))
  const totals = { candidates: candidates.length, portal: 0, email: 0, failed: 0 }
  for (let start = 0; start < candidates.length; start += 4) {
    await Promise.all(candidates.slice(start, start + 4).map(async ({ id, email, reminder }) => {
      const member = byEmail.get(email.toLowerCase())
      if (member?.status === "suspended") return
      try {
        const result = await sendReminder(id, email, member?.emailVerified ? member.id : undefined, reminder, now, Boolean(holiday))
        if (result.portal) totals.portal++
        if (result.emailSent) totals.email++
        if (result.failed) totals.failed++
      } catch (error) {
        totals.failed++
        logError(error as Error, { context: "internship_reminder_delivery", kind: reminder.kind })
      }
    }))
  }

  return totals
}
