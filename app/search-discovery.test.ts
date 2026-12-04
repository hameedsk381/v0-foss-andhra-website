import { describe, expect, it, vi } from "vitest"
import robots from "./robots"
import sitemap from "./sitemap"

const { findMany, updatedAt } = vi.hoisted(() => ({
  findMany: vi.fn(),
  updatedAt: new Date("2026-11-20"),
}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    program: { findMany: async () => [{ name: "fossync", status: "inactive" }] },
    blogPost: { findMany: async () => [{ slug: "student-guide", updatedAt }] },
    event: { findMany: async () => [{ id: "workshop", updatedAt }] },
    careerOpening: { findMany },
    programClub: { findMany: async () => [] },
    chapter: { findMany: async () => [] },
    learningTrack: { findMany: async () => [{
      slug: "git-github-basics",
      updatedAt,
      LearningLesson: [{ slug: "first-commit", updatedAt }],
    }] },
  },
}))

describe("public search discovery", () => {
  it("advertises public hubs and eligible detail pages with real modification dates", async () => {
    findMany.mockResolvedValue([
      { slug: "open", status: "open", applyDeadline: null, updatedAt },
      { slug: "expired", status: "open", applyDeadline: new Date("2000-01-01"), updatedAt },
    ])
    const entries = new Map((await sitemap()).map((entry) => [new URL(entry.url).pathname, entry]))

    for (const path of ["/clubs", "/chapters", "/learn", "/te"]) {
      expect(entries.get(path)).toBeDefined()
      expect(entries.get(path)?.lastModified).toBeUndefined()
    }
    for (const path of ["/blog/student-guide", "/events/workshop", "/careers/open", "/learn/git-github-basics/first-commit"]) {
      expect(entries.get(path)?.lastModified).toEqual(updatedAt)
    }
    expect(entries.has("/careers/expired")).toBe(false)
    expect(entries.has("/programs/fossync")).toBe(false)
    expect(entries.has("/programs/fosstar")).toBe(true)
  })

  it("gives all crawlers the public sitemap and excludes portal paths", () => {
    expect(robots()).toMatchObject({
      sitemap: "https://fossap.in/sitemap.xml",
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: expect.arrayContaining(["/admin$", "/admin/", "/member$", "/member/"]),
      },
    })
  })
})
