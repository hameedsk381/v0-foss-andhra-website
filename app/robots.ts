import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin$",
        "/admin/",
        "/member$",
        "/member/",
        "/login",
        "/membership/success",
        "/profile/",
        "/careers/offer/",
      ],
    },
    sitemap: "https://fossap.in/sitemap.xml",
  }
}
