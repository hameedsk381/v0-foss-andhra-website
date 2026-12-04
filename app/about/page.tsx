import type { Metadata } from "next"
import { getPublishedPrograms } from "@/lib/published-programs"
import { getPublishedPage } from "@/lib/published-page"
import AboutPageClient from "./AboutPageClient"

export const metadata: Metadata = {
  title: "About FOSS Andhra - Our Mission and Vision",
  description:
    "Learn about FOSS Andhra's mission to promote free and open source software across education, governance, and society in Andhra Pradesh.",
  keywords: "FOSS Andhra, about, mission, vision, open source, free software, Andhra Pradesh",
  alternates: { canonical: "/about" },
}

export const dynamic = "force-dynamic"

export default async function AboutPage() {
  const [story, programs] = await Promise.all([getPublishedPage("about"), getPublishedPrograms()])
  return <AboutPageClient story={story} programs={Object.values(programs)} />
}
