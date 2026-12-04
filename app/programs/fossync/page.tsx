import type { Metadata } from "next"
import { getPublishedPrograms } from "@/lib/published-programs"
import { notFound } from "next/navigation"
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
  const program = (await getPublishedPrograms()).fossync
  if (!program) notFound()
  return <FOSSynCPageClient programData={program} />
}
