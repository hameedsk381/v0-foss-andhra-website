import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { PROGRAMS_BY_ID } from "@/lib/programs"
import FOSSynCPageClient from "./FOSSynCPageClient"

export const metadata: Metadata = {
  title: "FOSSynC — Student FOSS Clubs in Andhra Pradesh",
  description:
    "FOSSynC helps colleges across Andhra Pradesh start student-led open source clubs with mentorship, resources, hackathons, and community support.",
  alternates: { canonical: "/programs/fossync" },
  openGraph: {
    title: "FOSSynC — Student FOSS Clubs in Andhra Pradesh",
    description: "Start a FOSS club at your college with FOSSynC's mentorship and resources.",
    url: "https://fossap.in/programs/fossync",
  },
}

export const dynamic = "force-dynamic"

export default async function FOSSynCPage() {
  const program = await prisma.program.findFirst({
    where: { OR: [{ name: "fossync" }, { id: "fossync" }], status: "active" },
    select: { title: true, description: true },
  }).catch((error) => {
    console.error("FOSSynC: failed to load program content", error)
    return null
  })
  const fallback = PROGRAMS_BY_ID.fossync
  const description = program?.description?.trim()
  const hasLegacyCounts = description && /(?:\b9\+|\b700\+|nine active chapters)/i.test(description)

  return <FOSSynCPageClient
    title={program?.title || fallback.displayName}
    description={description && !hasLegacyCounts ? description : fallback.description}
  />
}
