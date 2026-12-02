import type { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { ACTIVITY_PAGE_SIZE, internshipActivitySummary } from "@/lib/internships"
import { prisma } from "@/lib/prisma"

export async function internshipActivityHistory(request: Request, internship: Prisma.InternshipWhereInput) {
  const before = z.iso.date().safeParse(new URL(request.url).searchParams.get("before"))
  if (!before.success) return NextResponse.json({ error: "Choose a valid activity date" }, { status: 400 })

  const rows = await prisma.internshipActivity.findMany({
    where: { internship, activityDate: { lt: new Date(`${before.data}T00:00:00.000Z`) } },
    orderBy: { activityDate: "desc" },
    take: ACTIVITY_PAGE_SIZE + 1,
    include: { task: { select: { title: true } } },
  })
  return NextResponse.json({
    entries: rows.slice(0, ACTIVITY_PAGE_SIZE).map(internshipActivitySummary),
    hasMore: rows.length > ACTIVITY_PAGE_SIZE,
  })
}
