import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { getPublishedPage } from "@/lib/published-page"
import type { Metadata } from "next"
import TermsOfServicePageClient from "./TermsOfServicePageClient"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms and conditions for using FOSS Andhra's website, programs, and services.",
  alternates: { canonical: "/terms-of-service" },
}

export const dynamic = "force-dynamic"

export default async function TermsOfServicePage() {
  const page = await getPublishedPage("terms-of-service")
  if (page?.content.trim()) return (
    <article className="container mx-auto max-w-4xl space-y-6 px-4 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{page.title}</h1>
      <div className="prose max-w-none break-words"><ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown></div>
    </article>
  )
  return <TermsOfServicePageClient />
}
