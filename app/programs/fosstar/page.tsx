import { notFound } from "next/navigation"
import { getPublishedPrograms } from "@/lib/published-programs"
import type { Metadata } from "next"
import FOSStarPageClient from "./FOSStarPageClient"

export const metadata: Metadata = {
  title: "FOSStar — FOSS Andhra Membership Program",
  description:
    "Join FOSStar, FOSS Andhra's membership program for students, professionals, and institutions. Connect and contribute to open source in Andhra Pradesh.",
  alternates: { canonical: "/programs/fosstar" },
  openGraph: {
    title: "FOSStar — FOSS Andhra Membership Program",
    description: "Join the FOSStar membership program and connect with the FOSS community across Andhra Pradesh.",
    url: "https://fossap.in/programs/fosstar",
  },
}

export const dynamic = "force-dynamic"

export default async function FOSStarPage() {
  const program = (await getPublishedPrograms()).fosstar
  if (!program) notFound()
  return <FOSStarPageClient programData={program} />
}
