import { prisma } from "@/lib/prisma"
import { sendEmail } from "@/lib/email"
import { logError } from "@/lib/logger"
import { baseUrl } from "@/lib/internship-offer"
import { internshipChatPlacement } from "@/lib/internships"
import { sendPushToUser } from "@/lib/push-notifications"

type Notice = { type: string; title: string; message: string; link: string }
const escape = (value: string) => value.replace(/[&<>"']/g, (character) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] ?? character
))
const messageCooldown = 15 * 60 * 1000

export async function sendInternshipNoticeEmail(email: string, notice: Notice, action = "Open FOSS Andhra") {
  const url = `${baseUrl()}${notice.link}`
  return sendEmail({
    to: email,
    subject: notice.title,
    html: `<p>${escape(notice.message)}</p><p><a href="${escape(url)}">${escape(action)}</a></p>`,
    text: `${notice.message}\n\n${action}: ${url}`,
  })
}

async function deliver(email: string, userId: string | undefined, notice: Notice, sendMail = true) {
  const actions = []
  if (userId) actions.push(prisma.notification.create({ data: { userId, ...notice } }))
  if (sendMail) actions.push(sendInternshipNoticeEmail(email, notice))
  if (sendMail && userId && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    actions.push(sendPushToUser(userId, {
      title: "FOSS Andhra Internships",
      message: "You have a new internship update.",
      url: notice.link,
      icon: "/android-chrome-192x192.png",
      badge: "/android-chrome-192x192.png",
      type: notice.type,
    }))
  }
  for (const result of await Promise.allSettled(actions)) {
    if (result.status === "rejected") logError(result.reason as Error, { context: "internship_notification_delivery", type: notice.type })
  }
}

export async function notifyInternshipPerson(email: string | null | undefined, notice: Notice) {
  if (!email?.trim()) return
  try {
    const member = await prisma.member.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
      select: { id: true, status: true, emailVerified: true },
    })
    if (member?.status === "suspended") return
    await deliver(email.trim(), member?.emailVerified ? member.id : undefined, notice, notice.type !== "internship_activity")
  } catch (error) {
    logError(error as Error, { context: "internship_notification", type: notice.type })
  }
}

export async function notifyInternshipChannel(channel: {
  id: string; name: string; domain: string | null; kind: string; isPublic: boolean; archived: boolean
}, senderId?: string) {
  if (!channel.domain || channel.kind !== "channel" || channel.isPublic || channel.archived) return
  try {
    const placements = await prisma.internship.findMany({
      where: {
        department: { equals: channel.domain, mode: "insensitive" },
        ...internshipChatPlacement(),
      },
      select: { email: true },
    })
    const recipients = await prisma.member.findMany({
      where: {
        ...(senderId ? { id: { not: senderId } } : {}),
        status: "active", expiryDate: { gt: new Date() }, emailVerified: { not: null },
        OR: [
          { email: { in: placements.map(({ email }) => email), mode: "insensitive" } },
          { ChatMember: { some: { channelId: channel.id, role: { in: ["member", "moderator"] } } } },
        ],
      },
      select: { id: true, email: true },
    })
    if (!recipients.length) return
    const title = senderId ? `New internship chat message in #${channel.name}` : `Internship announcement in #${channel.name}`
    const notice = {
      type: senderId ? "internship_chat" : "internship_announcement",
      title,
      message: senderId ? "Open Member Chat to read the latest update." : "The FOSS Andhra team posted an update. Open Member Chat to read it.",
      link: `/member/chat?channel=${encodeURIComponent(channel.id)}`,
    }
    const recent = senderId ? await prisma.notification.findMany({
      where: { userId: { in: recipients.map(({ id }) => id) }, type: notice.type, link: notice.link,
        createdAt: { gte: new Date(Date.now() - messageCooldown) } },
      distinct: ["userId"], select: { userId: true },
    }) : []
    const muted = new Set(recent.map(({ userId }) => userId))
    for (let index = 0; index < recipients.length; index += 8) {
      await Promise.all(recipients.slice(index, index + 8).map(({ id, email }) => (
        muted.has(id) ? deliver(email, id, { ...notice, type: "internship_chat_activity" }, false) : deliver(email, id, notice)
      )))
    }
  } catch (error) {
    logError(error as Error, { context: "internship_channel_notification", channelId: channel.id })
  }
}
