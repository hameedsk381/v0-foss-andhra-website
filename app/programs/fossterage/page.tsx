import { notFound } from "next/navigation"
import { getPublishedPrograms } from "@/lib/published-programs"
import type { Metadata } from "next"
import FOSSteragePageClient from "./FOSSteragePageClient"

export const metadata: Metadata = {
  title: "FOSSterage — FOSS Knowledge Repository",
  description:
    "FOSSterage is FOSS Andhra's open knowledge repository for free and open source software resources, documentation, and learning materials in Andhra Pradesh.",
  alternates: { canonical: "/programs/fossterage" },
  openGraph: {
    title: "FOSSterage — FOSS Knowledge Repository",
    description: "Access FOSS Andhra's curated open source resources, docs, and learning materials.",
    url: "https://fossap.in/programs/fossterage",
  },
}

export const dynamic = "force-dynamic"

export default async function FOSSteragePage() {
  const program = (await getPublishedPrograms()).fossterage
  if (!program) notFound()
  return <FOSSteragePageClient programData={program} />
}
