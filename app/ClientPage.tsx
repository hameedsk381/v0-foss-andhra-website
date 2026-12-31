"use client"

import Link from "next/link"
import Image from "next/image"
import { motion, useReducedMotion } from "framer-motion"
import {
  ArrowRight,
  BookOpen,
  ShieldCheck,
  Globe,
  Heart,
  Calendar,
  MapPin,
  Users,
} from "lucide-react"
import type { ProgramId } from "@/lib/programs"
import type { PublishedPrograms } from "@/lib/published-programs"
import type { HomeContent } from "@/lib/site-content"
import { cn } from "@/lib/utils"
import { SkipLink } from "@/components/skip-link"
import { OrganizationJsonLd } from "@/components/structured-data"
import { useOpenings } from "@/components/home/use-openings"
import { OpeningsSection } from "@/components/home/openings-section"
import { OpeningsPopup } from "@/components/home/openings-popup"
import { TaglineReveal } from "@/components/tagline-reveal"
import { TeluguTribeSection } from "@/components/home/telugutribe-section"

/* ── Icon resolver (content stores icon names as strings) ─ */

const ICONS: Record<string, typeof BookOpen> = {
  "book-open": BookOpen,
  "shield-check": ShieldCheck,
  heart: Heart,
  globe: Globe,
  users: Users,
  calendar: Calendar,
  "map-pin": MapPin,
}

function iconFor(name: string) {
  return ICONS[name] ?? BookOpen
}

/* ── Miller's law: seven programmes chunked into three groups ── */

const PROGRAM_GROUPS: { label: string; ids: ProgramId[] }[] = [
  { label: "Join the community", ids: ["fosstar"] },
  { label: "Learn & build", ids: ["fossync", "fosspeaks", "fosstorm"] },
  { label: "Adopt, fund & share", ids: ["fosserve", "fosstart", "fossterage"] },
]

/* ── Animation helper ─────────────────────────────────── */

/* One heading, body and small size below the hero. */
const H2 = "font-display text-3xl font-bold leading-tight text-foreground text-balance sm:text-4xl"
const TEXT_LINK = "inline-flex min-h-11 items-center gap-2 text-base font-semibold text-primary underline-offset-4 hover:underline"

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } },
}

const stagger = (d = 0.06) => ({
  hidden: {},
  visible: { transition: { staggerChildren: d, delayChildren: 0.02 } },
})

/* ── Component ────────────────────────────────────────── */

export default function Home({ content, programs }: { content: HomeContent; programs: PublishedPrograms }) {
  const reduced = useReducedMotion()
  const from = (p: object) => (reduced ? {} : p)
  const { openings, loading: openingsLoading } = useOpenings()

  return (
    <>
      <SkipLink />
      <OpeningsPopup openings={openings} />
      <OrganizationJsonLd
        name="FOSS Andhra"
        url="https://fossap.in"
        logo="https://fossap.in/logos/foss-andhra-logo.png"
        description="Free and Open Source Software community in Andhra Pradesh"
        socialProfiles={["https://x.com/fossandhra","https://linkedin.com/company/fossandhra","https://github.com/fossandhra","https://youtube.com/@fossandhra"]}
      />

      <div className="flex flex-col min-h-screen">

        {/* ══ HERO — full-width headline over a wide photo stage ══ */}
        <section id="main-content" className="w-full site-hero-surface border-b border-border pt-12 sm:pt-20">
          <motion.div
            className="app-container flex flex-col items-center text-center"
            initial={from({ y: 16 })}
            animate={{ y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="max-w-6xl font-display text-[clamp(2.75rem,7vw,6.5rem)] font-bold leading-[0.98] tracking-[-0.04em] text-foreground">
              {content.heroTitle} <span className="text-primary">{content.heroTitleHighlight}</span>
            </h1>
            <p className="mt-6 max-w-[58ch] text-base leading-relaxed text-muted-foreground">{content.heroSubtitle}</p>
            <div className="mt-7 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row">
              <Link href={content.heroCtaPrimaryHref} className="cta-primary">
                {content.heroCtaPrimaryLabel} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href={content.heroCtaSecondaryHref} className={TEXT_LINK}>
                {content.heroCtaSecondaryLabel}
              </Link>
            </div>
          </motion.div>

          <div className="app-container mt-10 pb-6 sm:mt-14 sm:pb-10">
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg sm:aspect-[21/9]">
              <Image src={content.heroImage} alt="FOSS Andhra community summit" fill priority quality={90} sizes="(min-width: 1280px) 1200px, 100vw" className="object-cover object-center" />
            </div>
          </div>
        </section>

        {/* ══ NUMBERS AND CAMPUSES ═══════════════════════════ */}
        {(content.stats.length > 0 || content.campusNames.length > 0) && (
          <section className="w-full border-b border-border bg-background py-8" aria-label="Community at a glance">
            <div className="app-container">
              {content.stats.length > 0 && (
                <dl className="grid grid-cols-2 gap-6 sm:flex sm:justify-between">
                  {content.stats.map(({ value, label }) => (
                    <div key={label} className="flex flex-col-reverse text-center">
                      <dt className="text-sm text-muted-foreground">{label}</dt>
                      <dd className="font-display text-3xl font-bold tabular-nums text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {content.campusNames.length > 0 && (
                <ul className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-muted-foreground" aria-label="Approved FOSSynC campuses">
                  {content.campusNames.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* ══ OUR PROJECT — TeluguTribe ══════════════════════ */}
        <TeluguTribeSection />

        {/* ══ OPENINGS — careers & internships ═══════════════ */}
        <OpeningsSection openings={openings} loading={openingsLoading} />

        {/* ══ TAGLINE REVEAL ═════════════════════════════════ */}
        {content.tagline?.trim() ? (
          <section className="w-full border-b border-border bg-card py-16 sm:py-24">
            <div className="app-container">
              <TaglineReveal text={content.tagline} />
            </div>
          </section>
        ) : null}

        {/* ══ GOALS ══════════════════════════════════════════ */}
        <section className="w-full section-shell">
          <div className="app-container">
            <h2 className={cn(H2, "max-w-4xl")}>{content.aboutLead}</h2>
            <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-3">
              {content.goals.map((goal) => (
                <div key={goal.number} className="border-t border-border pt-5">
                  <h3 className="mb-2 font-display text-base font-bold text-foreground">{goal.title}</h3>
                  <p className="text-base leading-relaxed text-muted-foreground">{goal.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ══ PROGRAMS ═══════════════════════════════════════ */}
        <section className="w-full site-section-cool section-shell border-y border-border">
          <div className="app-container">
            <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <h2 className={H2}>{content.programsHeading}</h2>
              <Link href="/programs" className={TEXT_LINK}>
                All programmes <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="space-y-12">
              {PROGRAM_GROUPS.filter(({ ids }) => ids.some((id) => programs[id])).map((group) => (
                <div key={group.label} className="grid gap-4 lg:grid-cols-[14rem_1fr]">
                  <h3 className="pt-5 font-display text-base font-bold text-foreground">{group.label}</h3>
                  <motion.ul variants={stagger()} initial={reduced ? false : "hidden"} whileInView="visible" viewport={{ once: true, margin: "-60px" }}>
                    {[...group.ids].sort((a, b) => (programs[a]?.displayOrder ?? 0) - (programs[b]?.displayOrder ?? 0)).map((id) => {
                      const p = programs[id]
                      if (!p) return null
                      return (
                        <motion.li key={p.id} variants={fadeUp} className="border-t border-border">
                          <Link href={`/programs/${p.slug}`} className="group flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:gap-6">
                            <span className="flex w-32 shrink-0 items-center">
                              <Image src={p.logo} unoptimized alt="" width={100} height={28} className="h-7 w-auto object-contain" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-display text-base font-bold text-foreground group-hover:text-primary">
                                {p.displayName}
                                {p.id === "fosstar" && <span className="ml-2 font-normal text-primary">Start here</span>}
                              </span>
                              <span className="line-clamp-2 block max-w-[65ch] text-base text-muted-foreground">{p.description}</span>
                            </span>
                            <ArrowRight className="hidden h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-1 sm:block" />
                          </Link>
                        </motion.li>
                      )
                    })}
                  </motion.ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ══ EVENTS ═════════════════════════════════════════ */}
        <section className="w-full section-shell">
          <div className="app-container grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="max-w-xl">
              <h2 className={H2}>{content.eventsHeading}</h2>
              <p className="mt-4 text-base leading-relaxed text-muted-foreground">{content.eventsSubtitle}</p>
              <div className="mt-7 flex flex-col items-start gap-x-6 gap-y-2 sm:flex-row sm:items-center">
                <Link href={content.eventsPrimaryHref} className="cta-primary">
                  {content.eventsPrimaryLabel} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href={content.eventsSecondaryHref} className={TEXT_LINK}>
                  {content.eventsSecondaryLabel}
                </Link>
              </div>
            </div>

            <ul className="divide-y divide-border border-y border-border">
              {content.eventTypes.map(({ icon, title, description }) => {
                const Icon = iconFor(icon)
                return (
                  <li key={title} className="flex gap-4 py-5">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-base font-bold text-foreground">{title}</p>
                      <p className="text-base text-muted-foreground">{description}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        {/* ══ COMMUNITY PHOTOS ══════════════════════════════ */}
        <section className="w-full site-section-cool section-shell border-y border-border">
          <div className="app-container">
            <h2 className={cn(H2, "mb-8")}>{content.photosHeading}</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">
              {[content.featuredPhoto, ...content.photos].map((photo, i) => (
                <figure key={photo.title} className={cn("group flex flex-col", i === 0 && "col-span-2 row-span-2")}>
                  <div className={cn("relative overflow-hidden rounded-lg", i === 0 ? "aspect-[4/3] lg:aspect-auto lg:flex-1" : "aspect-[4/3]")}>
                    <Image src={photo.src} alt={photo.title} fill sizes={i === 0 ? "(min-width: 1024px) 600px, 100vw" : "(min-width: 1024px) 300px, 50vw"} className="object-cover transition-transform duration-200 group-hover:scale-[1.02]" />
                  </div>
                  <figcaption className="mt-2 text-sm">
                    <span className="block font-semibold text-foreground">{photo.title}</span>
                    <span className="block text-muted-foreground">{photo.sub}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* ══ VALUES ════════════════════════════════════════ */}
        <section className="w-full section-shell">
          <div className="app-container">
            <h2 className={cn(H2, "mb-10 max-w-2xl")}>{content.valuesHeading}</h2>
            <div className="grid grid-cols-1 gap-x-12 md:grid-cols-2">
              {content.values.map(({ icon, title, description }, i) => {
                const Icon = iconFor(icon)
                return (
                  <div key={i} className="flex gap-4 border-t border-border py-6">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <h3 className="mb-1 font-display text-base font-bold text-foreground">{title}</h3>
                      <p className="text-base leading-relaxed text-muted-foreground">{description}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* ══ JOIN ═══════════════════════════════════════════ */}
        <section className="w-full bg-[#005ca8] py-20 text-center text-white sm:py-28">
          <div className="app-container flex flex-col items-center">
            <h2 className="max-w-3xl font-display text-3xl font-bold leading-tight text-balance text-white sm:text-4xl">{content.joinHeading}</h2>
            <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-white/90">{content.joinSubtitle}</p>
            <div className="mt-8 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row">
              <Link href={content.joinPrimaryHref} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#005ca8] transition-colors hover:bg-white/90">
                {content.joinPrimaryLabel}
              </Link>
              <Link href={content.joinSecondaryHref} className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-white underline-offset-4 hover:underline">
                {content.joinSecondaryLabel} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

      </div>
    </>
  )
}
