import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { getPublishedPage } from "@/lib/published-page"
import type { Metadata } from "next"
import RefundPolicyClientPage from "./RefundPolicyClientPage"

export const metadata: Metadata = {
  title: "Refund Policy",
  description: "Refund and cancellation terms for FOSS Andhra's memberships, internship fees, events, and other services.",
  alternates: { canonical: "/refund-policy" },
}

export const dynamic = "force-dynamic"

export default async function RefundPolicyPage() {
  const page = await getPublishedPage("refund-policy")
  if (page?.content.trim()) return (
    <article className="container mx-auto max-w-4xl space-y-6 px-4 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{page.title}</h1>
      <div className="prose max-w-none break-words"><ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown></div>
    </article>
  )
  return <RefundPolicyClientPage />
}
