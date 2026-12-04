import { prisma } from "@/lib/prisma"

export async function getPublishedPage(slug: string) {
  return prisma.content.findFirst({
    where: { slug, type: "page", status: "published" },
    select: { title: true, content: true, metaDescription: true, updatedAt: true },
  }).catch((error) => {
    console.error("Could not load published page", slug, error)
    return null
  })
}
