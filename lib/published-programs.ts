import { prisma } from "@/lib/prisma"
import { PROGRAMS, type ProgramDefinition, type ProgramId } from "@/lib/programs"

export type PublishedProgram = ProgramDefinition & { tagline: string | null; mission: string | null; color: string | null; displayOrder: number }
export type PublishedPrograms = Partial<Record<ProgramId, PublishedProgram>>

export async function getPublishedPrograms(): Promise<PublishedPrograms> {
  const rows = await prisma.program.findMany({
    where: { name: { in: PROGRAMS.map(({ slug }) => slug) } },
    select: { name: true, title: true, description: true, status: true, tagline: true, mission: true, color: true, logo: true, displayOrder: true },
  })
  const saved = new Map(rows.map((row) => [row.name, row]))
  const programs: PublishedPrograms = {}
  for (const fallback of PROGRAMS) {
    const row = saved.get(fallback.slug)
    if (row && row.status !== "active") continue
    programs[fallback.id] = {
      ...fallback,
      displayName: row?.title || fallback.displayName,
      tagline: row?.tagline || null,
      mission: row?.mission || null,
      color: row?.color && /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : null,
      logo: row?.logo && /^(?:\/(?![/\\])|https?:\/\/)/i.test(row.logo) ? row.logo : fallback.logo,
      displayOrder: row?.displayOrder ?? 0,
      description: row?.description && !(fallback.id === "fossync" && /(?:\b9\+|\b700\+|nine active chapters)/i.test(row.description))
        ? row.description
        : fallback.description,
    }
  }
  return programs
}
