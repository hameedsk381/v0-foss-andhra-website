import { notFound } from "next/navigation"
import { getPublishedPrograms } from "@/lib/published-programs"
import type { Metadata } from "next"
import FOSStartPageClient from "./FOSStartPageClient"

export const metadata: Metadata = {
  title: "FOSStart — Open Source Startup Incubation",
  description:
    "FOSStart incubates open source startups in Andhra Pradesh with seed funding, mentorship, and a network of FOSS entrepreneurs.",
  alternates: { canonical: "/programs/fosstart" },
  openGraph: {
    title: "FOSStart — Open Source Startup Incubation",
    description: "Launch your open source startup in Andhra Pradesh with FOSStart funding and mentorship.",
    url: "https://fossap.in/programs/fosstart",
  },
}

export const dynamic = "force-dynamic"

export default async function FOSStartPage() {
  const program = (await getPublishedPrograms()).fosstart
  if (!program) notFound()
  return <FOSStartPageClient programData={program} />
}
