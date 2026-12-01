import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { createHash } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { getCurrentMember } from "@/lib/member/session"
import { slugify } from "@/lib/careers"
import { internshipToday } from "@/lib/internships"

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
  if (membership && channel.isPublic) return { channel, membership }
  if (membership?.role === "internship-auto") {
    if (!channel.domain || channel.kind !== "channel") return null
    const member = await prisma.member.findUnique({ where: { id: memberId }, select: { email: true } })
    if (!member || !(await prisma.internship.findFirst({
      where: { ...internshipChatScope(member.email), department: { equals: channel.domain, mode: "insensitive" } },
      select: { id: true },
    }))) return null
    return { channel, membership }
  }
  if (membership && membership.role !== "public-auto") return { channel, membership }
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

function internshipChatScope(email: string): Prisma.InternshipWhereInput {
  return {
    email: email.trim().toLowerCase(),
    completedAt: null,
    cancelledAt: null,
    AND: [
      { OR: [{ endDate: null }, { endDate: { gte: internshipToday() } }] },
      { OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }] },
    ],
  }
}

/** Reconcile internship-derived memberships while preserving admin grants and other placements. */
export async function syncInternshipChat(tx: Prisma.TransactionClient, memberId: string, email: string) {
  const placements = await tx.internship.findMany({
    where: { ...internshipChatScope(email), department: { not: null } },
    select: { department: true },
  })
  const departments = new Map<string, string>()
  for (const { department } of placements) {
    if (department) departments.set(department.toLowerCase(), department)
  }

  const channelIds = new Set<string>()
  for (const [key, department] of Array.from(departments).sort(([a], [b]) => a.localeCompare(b))) {
    const channels = await tx.chatChannel.findMany({
      where: { kind: "channel", isPublic: false, archived: false, domain: { equals: department, mode: "insensitive" } },
      select: { id: true },
    })
    if (channels.length) {
      channels.forEach(({ id }) => channelIds.add(id))
      continue
    }
    const hash = createHash("sha256").update(key).digest("hex").slice(0, 12)
    const base = slugify(department).replace(/^dm-/, "interns-").slice(0, 40) || "internship"
    const slug = `${base}-${hash}`
    const channel = await tx.chatChannel.upsert({
      where: { slug },
      update: {},
      create: { slug, name: `${base}-interns`, kind: "channel", isPublic: false, domain: department },
    })
    if (!channel.isPublic && !channel.archived && channel.kind === "channel" && channel.domain?.toLowerCase() === key) {
      channelIds.add(channel.id)
    }
  }

  const memberships = await tx.chatMember.findMany({
    where: { memberId, OR: [{ role: "internship-auto" }, { channelId: { in: Array.from(channelIds) } }] },
    select: { channelId: true, role: true },
  })
  const existing = new Set(memberships.map(({ channelId }) => channelId))
  const revoked = memberships.filter(({ channelId, role }) => role === "internship-auto" && !channelIds.has(channelId))
  const promoted = memberships.filter(({ channelId, role }) => role === "public-auto" && channelIds.has(channelId))
  const added = Array.from(channelIds).filter((channelId) => !existing.has(channelId))
  if (revoked.length) await tx.chatMember.deleteMany({
    where: { memberId, role: "internship-auto", channelId: { in: revoked.map(({ channelId }) => channelId) } },
  })
  if (promoted.length) await tx.chatMember.updateMany({
    where: { memberId, role: "public-auto", channelId: { in: promoted.map(({ channelId }) => channelId) } },
    data: { role: "internship-auto" },
  })
  if (added.length) await tx.chatMember.createMany({
    data: added.map((channelId) => ({ channelId, memberId, role: "internship-auto" })),
    skipDuplicates: true,
  })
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
