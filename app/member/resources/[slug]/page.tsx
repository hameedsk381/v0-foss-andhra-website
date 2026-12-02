import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { prisma } from "@/lib/prisma"
import { getCurrentMember } from "@/lib/member/session"
import { canMemberSeeResource, MEMBER_RESOURCE_TYPE } from "@/lib/member/tiers"

export const dynamic = "force-dynamic"

export default async function MemberResourcePage({ params }: { params: { slug: string } }) {
  const member = await getCurrentMember()
  if (!member) redirect("/login")
  if (!member.active) redirect("/member/resources")

  const resource = await prisma.content.findFirst({
    where: { slug: params.slug, type: MEMBER_RESOURCE_TYPE, status: "published" },
  })
  if (!resource || !canMemberSeeResource(resource.keywords, member.membershipType)) notFound()

  return (
    <article className="max-w-3xl space-y-4">
      <Link href="/member/resources" className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-primary hover:underline">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> All resources
      </Link>
      <div className="rounded-xl border bg-card p-4 sm:p-6">
        <h1 className="mb-4 break-words text-3xl font-semibold tracking-tight">{resource.title}</h1>
        <div className="prose max-w-none overflow-x-auto break-words">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{resource.content}</ReactMarkdown>
        </div>
      </div>
    </article>
  )
}
