import { MemberPageHeading } from "@/components/member/page-heading"
import Link from "next/link"
import { redirect } from "next/navigation"
import { BookOpen, Lock } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ResourceOpenButton } from "@/app/resources/open-button"
import { prisma } from "@/lib/prisma"
import { getCurrentMember } from "@/lib/member/session"
import { canMemberSeeResource, MEMBER_RESOURCE_TYPE } from "@/lib/member/tiers"

export const dynamic = "force-dynamic"

export default async function MemberResourcesPage() {
  const member = await getCurrentMember()
  if (!member) redirect("/login?callbackUrl=/member/resources")

  if (!member.active) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-3 py-10 text-center">
          <Lock className="mx-auto h-8 w-8 text-gray-400" />
          <h1 className="text-lg font-semibold">Resources are for active members</h1>
          <p className="text-sm text-gray-600">Your membership has expired. Renew to regain access.</p>
          <Link href="/member/membership/renew">
            <Button>Renew Membership</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const [all, downloads] = await Promise.all([prisma.content.findMany({
    where: { type: MEMBER_RESOURCE_TYPE, status: "published" },
    orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true, title: true, metaDescription: true, keywords: true, updatedAt: true },
  }), prisma.resourceItem.findMany({
    where: { status: "published" },
    orderBy: [{ featured: "desc" }, { order: "asc" }, { title: "asc" }],
    select: { id: true, slug: true, title: true, description: true, externalUrl: true, format: true },
  })])
  const resources = all.filter((r) => canMemberSeeResource(r.keywords, member.membershipType))

  return (
    <div className="space-y-4">
      <MemberPageHeading title="Member resources" description="Find guides and materials available to FOSS Andhra members." />

      {resources.length === 0 && downloads.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-gray-500">
            No resources have been published for your membership yet. Check back soon.
          </CardContent>
        </Card>
      ) : (
        <>
        {resources.length > 0 && <section className="space-y-3" aria-label="Member guides">
          <h2 className="text-lg font-semibold">Guides</h2>
          <div className="grid gap-3 md:grid-cols-2">
          {resources.map((r) => (
            <Link key={r.id} href={`/member/resources/${r.slug}`}>
              <Card className="h-full transition-shadow hover:shadow-md">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BookOpen className="h-4 w-4 shrink-0 text-primary" />
                    {r.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {r.metaDescription && <p className="line-clamp-2 text-sm text-gray-600">{r.metaDescription}</p>}
                  <p className="mt-2 text-xs text-gray-400">Updated {r.updatedAt.toLocaleDateString()}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
          </div>
        </section>}
        {downloads.length > 0 && <section className="space-y-3" aria-label="Downloads">
          <h2 className="text-lg font-semibold">Downloads</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {downloads.map((item) => <Card key={item.id} id={`download-${item.slug}`} className="scroll-mt-20">
              <CardHeader className="pb-2"><CardTitle className="text-base">{item.title}</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-muted-foreground">{item.description}</p>
                {item.format && <p className="text-muted-foreground">{item.format}</p>}
                <ResourceOpenButton id={item.id} url={item.externalUrl} />
              </CardContent>
            </Card>)}
          </div>
        </section>}
        </>
      )}
    </div>
  )
}
