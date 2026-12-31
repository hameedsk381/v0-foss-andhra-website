import type { MetadataRoute } from "next"
import { isOpeningAcceptingApplications, RESERVED_SLUGS } from "@/lib/careers"
import { getPublishedPrograms } from "@/lib/published-programs"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

const baseUrl = "https://fossap.in"
const publicPaths = [
  "", "/about", "/programs", "/events", "/telugutribe", "/blog", "/contact", "/membership",
  "/careers", "/internships", "/faq", "/gallery", "/clubs", "/chapters", "/learn", "/te",
  "/contribute", "/contribute/donate", "/contribute/sponsor", "/contribute/volunteer",
  "/privacy-policy", "/terms-of-service", "/refund-policy",
]

async function publicRoutes(label: string, load: () => Promise<MetadataRoute.Sitemap>) {
  try {
    return await load()
  } catch (error) {
    console.error(`Sitemap: failed to load ${label}`, error)
    return []
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const groups = await Promise.all([
    publicRoutes("programs", async () => Object.keys(await getPublishedPrograms()).map((slug) => ({ url: `${baseUrl}/programs/${slug}` }))),
    publicRoutes("blog posts", async () => {
      const posts = await prisma.blogPost.findMany({
        where: { status: "published" },
        select: { slug: true, updatedAt: true },
      })
      return posts.map(({ slug, updatedAt }) => ({ url: `${baseUrl}/blog/${slug}`, lastModified: updatedAt }))
    }),
    publicRoutes("events", async () => {
      const events = await prisma.event.findMany({
        where: { status: { in: ["upcoming", "ongoing", "past"] } },
        select: { id: true, updatedAt: true },
      })
      return events.map(({ id, updatedAt }) => ({ url: `${baseUrl}/events/${id}`, lastModified: updatedAt }))
    }),
    publicRoutes("career openings", async () => {
      const openings = await prisma.careerOpening.findMany({
        where: { status: "open", slug: { notIn: RESERVED_SLUGS } },
        select: { slug: true, updatedAt: true, status: true, applyDeadline: true },
      })
      return openings.filter(isOpeningAcceptingApplications).map(({ slug, updatedAt }) => ({
        url: `${baseUrl}/careers/${slug}`, lastModified: updatedAt,
      }))
    }),
    publicRoutes("campus clubs", async () => {
      const clubs = await prisma.programClub.findMany({
        where: { active: true, status: "approved", slug: { not: "register" } },
        select: { slug: true, updatedAt: true },
      })
      return clubs.map(({ slug, updatedAt }) => ({ url: `${baseUrl}/clubs/${slug}`, lastModified: updatedAt }))
    }),
    publicRoutes("city chapters", async () => {
      const chapters = await prisma.chapter.findMany({
        where: { status: "published" },
        select: { slug: true, updatedAt: true },
      })
      return chapters.map(({ slug, updatedAt }) => ({ url: `${baseUrl}/chapters/${slug}`, lastModified: updatedAt }))
    }),
    publicRoutes("learning tracks", async () => {
      const tracks = await prisma.learningTrack.findMany({
        where: { status: "published" },
        select: {
          slug: true,
          updatedAt: true,
          LearningLesson: { where: { status: "published" }, select: { slug: true, updatedAt: true } },
        },
      })
      return tracks.flatMap(({ slug, updatedAt, LearningLesson }) => {
        const url = `${baseUrl}/learn/${slug}`
        return [{ url, lastModified: updatedAt }, ...LearningLesson.map((lesson) => ({
          url: `${url}/${lesson.slug}`, lastModified: lesson.updatedAt,
        }))]
      })
    }),
  ])

  return [...publicPaths.map((path) => ({ url: `${baseUrl}${path}` })), ...groups.flat()]
}
