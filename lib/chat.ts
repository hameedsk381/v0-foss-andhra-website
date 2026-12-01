import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentMember } from "@/lib/member/session"
import { slugify } from "@/lib/careers"
import { logError } from "@/lib/logger"

export const MAX_MESSAGE_LENGTH = 4000
export const PAGE_SIZE = 50

/** Active-member filter used for the DM directory and DM targets. */
export const activeMemberWhere = () => ({ status: "active", expiryDate: { gt: new Date() } })

/**
 * Chat is for active FOSStar members only. Returns the member, or an error response.
 */
export async function requireChatMember() {
  const member = await getCurrentMember()
  if (!member) return { member: null, error: NextResponse.json({ error: "Please log in" }, { status: 401 }) }
  if (!member.active) {
    return {
      member: null,
      error: NextResponse.json({ error: "Chat is available to active FOSStar members. Renew to continue." }, { status: 403 }),
    }
  }
  return { member, error: null }
}

/**
 * Loads a channel the member may use. Public channels are open to every active member
 * (a membership row is created on first use to track read state); everything else,
 * including DMs, needs an existing membership.
 */
export async function getAccessibleChannel(channelId: string, memberId: string) {
  const channel = await prisma.chatChannel.findUnique({ where: { id: channelId } })
  if (!channel || channel.archived) return null

  const membership = await prisma.chatMember.findUnique({
    where: { channelId_memberId: { channelId, memberId } },
  })
  if (membership && (channel.isPublic || membership.role !== "public-auto")) return { channel, membership }
  if (!channel.isPublic || channel.kind !== "channel") return null

  const created = await prisma.chatMember.upsert({
    where: { channelId_memberId: { channelId, memberId } },
    update: {},
    create: { channelId, memberId, role: "public-auto" },
  })
  return { channel, membership: created }
}

/** Joins the member to every public channel so they show up in the list with read tracking. */
export async function joinPublicChannels(memberId: string) {
  const publics = await prisma.chatChannel.findMany({
    where: { isPublic: true, archived: false, kind: "channel" },
    select: { id: true },
  })
  if (publics.length === 0) return
  await prisma.chatMember.createMany({
    data: publics.map((c) => ({ channelId: c.id, memberId, role: "public-auto" })),
    skipDuplicates: true,
  })
}

export const dmSlug = (a: string, b: string) => `dm-${[a, b].sort().join("-")}`

/**
 * Adds an intern to the private channel for their internship domain, creating it if needed.
 * Never throws: chat setup must not break offer acceptance.
 */
export async function addToDomainChannel(memberId: string, domain: string | null | undefined) {
  if (!domain?.trim()) return
  try {
    // Prefer channels an admin tagged with this domain; otherwise use (or create) the default one.
    const tagged = await prisma.chatChannel.findMany({
      where: { kind: "channel", archived: false, domain: { equals: domain.trim(), mode: "insensitive" } },
      select: { id: true },
    })
    let channelIds = tagged.map((c) => c.id)
    if (channelIds.length === 0) {
      const slug = `${slugify(domain)}-interns`
      const channel = await prisma.chatChannel.upsert({
        where: { slug },
        update: {},
        create: {
          slug,
          name: slug,
          description: `${domain.trim()} interns and mentors`,
          kind: "channel",
          isPublic: false,
          domain: domain.trim(),
        },
      })
      if (channel.archived || channel.isPublic || channel.kind !== "channel" || channel.domain?.toLowerCase() !== domain.trim().toLowerCase()) return
      channelIds = [channel.id]
    }
    await prisma.$transaction([
      prisma.chatMember.updateMany({ where: { channelId: { in: channelIds }, memberId, role: "public-auto" }, data: { role: "member" } }),
      prisma.chatMember.createMany({ data: channelIds.map((channelId) => ({ channelId, memberId })), skipDuplicates: true }),
    ])
  } catch (error) {
    logError(error as Error, { context: "chat_add_domain_channel", domain })
  }
}

export interface ChatMessageRow {
  id: string
  memberId: string | null
  authorName: string
  body: string
  deletedAt: Date | null
  createdAt: Date
}

export function serializeMessage(m: ChatMessageRow, viewerMemberId: string | null) {
  return {
    id: m.id,
    memberId: m.memberId,
    authorName: m.authorName,
    isTeam: m.memberId === null,
    mine: viewerMemberId !== null && m.memberId === viewerMemberId,
    body: m.deletedAt ? null : m.body,
    deleted: !!m.deletedAt,
    createdAt: m.createdAt.toISOString(),
  }
}

/** Reads a page of messages: newest page by default, or everything after a cursor for polling. */
export async function readMessages(channelId: string, opts: { after?: string | null; before?: string | null }) {
  const after = opts.after ? new Date(opts.after) : null
  const before = opts.before ? new Date(opts.before) : null

  if (after && !Number.isNaN(after.getTime())) {
    return prisma.chatMessage.findMany({
      // gte + client-side de-dupe so messages sharing the cursor millisecond are not missed
      where: { channelId, createdAt: { gte: after } },
      orderBy: { createdAt: "asc" },
      take: 200,
    })
  }
  const rows = await prisma.chatMessage.findMany({
    where: {
      channelId,
      ...(before && !Number.isNaN(before.getTime()) ? { createdAt: { lt: before } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: PAGE_SIZE,
  })
  return rows.reverse()
}
