import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { uniqueMemberSlug } from "@/lib/member/public-profile"
import { requireAdminAccess } from "@/lib/auth/admin"
import { sendMemberWelcomeEmail } from "@/lib/email"
import crypto from "crypto"
import bcrypt from "bcryptjs"
import { z } from "zod"

export const dynamic = "force-dynamic"
const MEMBER_LIST_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  organization: true,
  designation: true,
  experience: true,
  interests: true,
  membershipType: true,
  status: true,
  membershipId: true,
  joinDate: true,
  expiryDate: true,
  createdAt: true,
  updatedAt: true,
} as const

const memberEdit = z.strictObject({
  id: z.string().min(1),
  email: z.email().max(200).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().min(1).max(40).optional(),
  organization: z.string().trim().max(200).nullable().optional(),
  designation: z.string().trim().max(200).nullable().optional(),
  experience: z.string().trim().max(1000).nullable().optional(),
  interests: z.string().trim().max(1000).nullable().optional(),
  membershipType: z.string().trim().min(1).max(100).optional(),
  status: z.enum(["active", "pending", "expired", "suspended"]).optional(),
  expiryDate: z.string().refine((date) => Number.isFinite(Date.parse(date))).optional(),
})

// GET all members
export async function GET(request: Request) {
  try {
    const authError = await requireAdminAccess(["viewer", "editor", "admin"])
    if (authError) return authError

    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status")
    const type = searchParams.get("type")
    const search = searchParams.get("search")

    const members = await prisma.member.findMany({
      where: {
        ...(status && status !== "all" && { status }),
        ...(type && type !== "all" && { membershipType: type }),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ]
        })
      },
      orderBy: { createdAt: 'desc' },
      select: MEMBER_LIST_SELECT,
    })

    return NextResponse.json({ success: true, data: members })
  } catch (error) {
    console.error("Error fetching members:", error)
    return NextResponse.json({ success: false, error: "Failed to fetch members" }, { status: 500 })
  }
}

// POST create new member
export async function POST(request: Request) {
  try {
    const authError = await requireAdminAccess(["editor", "admin"])
    if (authError) return authError

    const body = await request.json()

    if (!body?.name || !body?.email || !body?.phone) {
      return NextResponse.json(
        { success: false, error: "Name, email, and phone are required" },
        { status: 400 }
      )
    }

    // Generate unique membership ID
    const membershipId = `FOSS${Date.now()}`

    const expiryDate = body.expiryDate ? new Date(body.expiryDate) : new Date()
    if (!body.expiryDate) {
      expiryDate.setFullYear(expiryDate.getFullYear() + 1)
    }
    if (Number.isNaN(expiryDate.getTime())) {
      return NextResponse.json({ success: false, error: "Invalid expiryDate" }, { status: 400 })
    }

    // Onboarding credentials: unguessable placeholder password + a 24h
    // set-password token delivered by email. Clicking the link both sets the
    // password and verifies the email address.
    const resetToken = crypto.randomBytes(32).toString("hex")
    const resetTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const placeholderPassword = await bcrypt.hash(crypto.randomBytes(16).toString("hex"), 10)

    const member = await prisma.member.create({
      data: {
        name: body.name,
        email: body.email,
        phone: body.phone,
        organization: body.organization || null,
        designation: body.designation || null,
        experience: body.experience || null,
        interests: body.interests || null,
        membershipType: body.membershipType || "FOSStar Annual",
        membershipId,
        expiryDate,
        status: body.status || "active",
        password: placeholderPassword,
        resetToken,
        resetTokenExpiry,
        // Public profile is on by default; slug assigned once and kept stable
        publicSlug: await uniqueMemberSlug(body.name),
      },
      select: MEMBER_LIST_SELECT,
    })

    let emailSent = false
    try {
      const emailResult = await sendMemberWelcomeEmail(body.email, {
        name: body.name,
        membershipId,
        expiryDate,
        resetToken,
      })
      emailSent = Boolean(emailResult.success)
    } catch (emailError) {
      console.error("Welcome email failed for admin-created member:", emailError)
    }

    return NextResponse.json({
      success: true,
      data: member,
      message: emailSent
        ? "Member created — welcome email with set-password link sent"
        : "Member created, but the welcome email failed to send. Use the resend button once SMTP is configured.",
    })
  } catch (error) {
    console.error("Error creating member:", error)
    return NextResponse.json({ success: false, error: "Failed to create member" }, { status: 500 })
  }
}

// PUT update member
export async function PUT(request: Request) {
  try {
    const authError = await requireAdminAccess(["editor", "admin"])
    if (authError) return authError

    const parsed = memberEdit.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid member update" }, { status: 400 })
    const { id, expiryDate, email, ...data } = parsed.data
    if (email !== undefined) {
      const current = await prisma.member.findUnique({ where: { id }, select: { email: true } })
      if (!current) return NextResponse.json({ success: false, error: "Member not found" }, { status: 404 })
      if (current.email.toLowerCase() !== email.toLowerCase()) {
        return NextResponse.json({ success: false, error: "This form cannot change a member’s sign-in email" }, { status: 400 })
      }
    }

    const member = await prisma.member.update({
      where: { id },
      data: {
        ...data,
        ...(expiryDate ? { expiryDate: new Date(expiryDate) } : {}),
      },
      select: MEMBER_LIST_SELECT,
    })

    return NextResponse.json({ success: true, data: member, message: "Member updated successfully" })
  } catch (error) {
    console.error("Error updating member:", error)
    return NextResponse.json({ success: false, error: "Failed to update member" }, { status: 500 })
  }
}

// DELETE members
export async function DELETE(request: Request) {
  try {
    const authError = await requireAdminAccess(["admin"])
    if (authError) return authError

    const body = await request.json()
    const { ids } = body

    if (!ids || !Array.isArray(ids)) {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 })
    }

    await prisma.member.deleteMany({
      where: {
        id: {
          in: ids
        }
      }
    })

    return NextResponse.json({ success: true, message: "Members deleted successfully" })
  } catch (error) {
    console.error("Error deleting members:", error)
    return NextResponse.json({ success: false, error: "Failed to delete members" }, { status: 500 })
  }
}
