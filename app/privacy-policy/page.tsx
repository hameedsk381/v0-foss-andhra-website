import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { getPublishedPage } from "@/lib/published-page"
import type { Metadata } from "next"
import PrivacyPolicyClientPage from "./PrivacyPolicyClientPage"

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How FOSS Andhra collects, uses, and protects your personal data across our website, programs, events, and services.",
  alternates: { canonical: "/privacy-policy" },
}

export const dynamic = "force-dynamic"

export default async function PrivacyPolicyPage() {
  const page = await getPublishedPage("privacy-policy")
  if (page?.content.trim()) return (
    <article className="container mx-auto max-w-4xl space-y-6 px-4 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{page.title}</h1>
      <div className="prose max-w-none break-words"><ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown></div>
    </article>
  )
  return <PrivacyPolicyClientPage />
}
