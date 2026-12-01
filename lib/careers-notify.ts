import { prisma } from "@/lib/prisma"
import { logError } from "@/lib/logger"
import { sendPushToUser } from "@/lib/push-notifications"
import { formatDateTime, formatLongDate, officeLine } from "@/lib/internship-offer"

const APPLICATIONS_LINK = "/member/applications"

/**
 * Posts a career update to the applicant's member portal (bell + My Applications) and,
 * if they enabled it, a browser push. Applicants are matched to members by email.
 * Never throws: a failed notification must not fail the HR action.
 */
async function notifyApplicant(email: string, type: string, title: string, message: string) {
  try {
    const member = await prisma.member.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
      select: { id: true },
    })
    if (!member) return false

    await prisma.notification.create({
      data: { userId: member.id, type, title, message, link: APPLICATIONS_LINK },
    })
    await sendPushToUser(member.id, { title, message, url: APPLICATIONS_LINK, type }).catch(() => undefined)
    return true
  } catch (error) {
    logError(error as Error, { context: "career_portal_notification", type })
    return false
  }
}

export const notifyApplicationReceived = (email: string, roleTitle: string) =>
  notifyApplicant(
    email,
    "career_application",
    "Application received",
    `We received your application for ${roleTitle}. You can track its status in My Applications.`,
  )

export const notifyInterview = (email: string, roleTitle: string, at: Date) =>
  notifyApplicant(
    email,
    "career_interview",
    "You're invited to an interview",
    `${roleTitle}: ${formatDateTime(at)} (IST) at ${officeLine()}.`,
  )

export const notifyOffer = (email: string, roleTitle: string, ref: string, startDate: Date) =>
  notifyApplicant(
    email,
    "career_offer",
    "Your offer letter is ready",
    `Offer ${ref} for ${roleTitle}, starting ${formatLongDate(startDate)}. Open My Applications to read and accept it.`,
  )

export const notifyOfferAccepted = (email: string, roleTitle: string, startDate: Date) =>
  notifyApplicant(
    email,
    "career_offer_accepted",
    "Offer accepted — welcome aboard",
    `You accepted the ${roleTitle} offer. See you on ${formatLongDate(startDate)} at ${officeLine()}.`,
  )

export const notifyRejected = (email: string, roleTitle: string) =>
  notifyApplicant(
    email,
    "career_update",
    "Update on your application",
    `Thank you for applying for ${roleTitle}. We are unable to offer you a place this time. Keep an eye on Careers for new openings.`,
  )
