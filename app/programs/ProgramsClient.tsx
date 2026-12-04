"use client"

import Link from "next/link"
import Image from "next/image"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowRight } from "lucide-react"
import { PILLARS } from "@/lib/programs"
import type { PublishedPrograms } from "@/lib/published-programs"
import { StaggerGroup, StaggerItem } from "@/components/motion-primitives"

const team = [
    { name: "Venkata Vishnu Vardhan", affiliation: "Andhra Loyola Institute of Engineering and Technology" },
    { name: "Akhila Reddy", affiliation: "Andhra Loyola Institute of Engineering and Technology" },
    { name: "Pranathi Balusu", affiliation: "SRM University Amaravathi" },
    { name: "Dinesh Dabbikar", affiliation: "Andhra Loyola College" },
]

export default function ProgramsClient({ programs }: { programs: PublishedPrograms }) {
    const reduced = useReducedMotion()

    return (
        <div className="flex flex-col min-h-screen">

            {/* ══ HERO — flat, two-column ═══════════════════════ */}
            <section className="w-full border-b border-border bg-primary/[0.06] py-10 sm:py-14">
                <div className="app-container grid gap-8 md:grid-cols-2 md:items-center md:gap-12">
                    <motion.div
                        initial={reduced ? {} : { opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <p className="eyebrow mb-4">What we do</p>

                        <h1 className="max-w-2xl font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                            Open source programmes in Andhra Pradesh
                        </h1>

                        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                            From a student&apos;s first Linux install to statewide open source policy —
                            each programme covers one stage of AP&apos;s open source pipeline.
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                            <Link href="/membership" className="cta-primary w-full sm:w-auto">
                                Join FOSStar <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link href="/events" className="cta-secondary w-full sm:w-auto">
                                Meet the community
                            </Link>
                        </div>
                    </motion.div>

                    <motion.div
                        className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border"
                        initial={reduced ? {} : { opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <Image src="/gallery/fosstar-summit.jpg" alt="FOSS Andhra programmes" fill priority className="object-cover object-center" />
                    </motion.div>
                </div>
            </section>

            {/* ══ PROGRAM CARDS — grouped by ecosystem pillar ═══ */}
            <section className="w-full section-shell bg-background">
                <div className="app-container space-y-12">
                    {PILLARS.filter((pillar) => pillar.programs.some((id) => programs[id])).map((pillar) => (
                        <div key={pillar.id}>
                            {/* Law of proximity: the pillar label stays tight to its cards */}
                            <div className="mb-4">
                                <p className="eyebrow mb-1.5">{pillar.label}</p>
                                <p className="text-sm text-muted-foreground max-w-xl">{pillar.tagline}</p>
                            </div>
                            <StaggerGroup
                                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                                gap={0.07}
                            >
                                {[...pillar.programs].sort((a, b) => (programs[a]?.displayOrder ?? 0) - (programs[b]?.displayOrder ?? 0)).map((programId) => {
                                    const p = programs[programId]
                                    if (!p) return null
                                    const featured = p.id === "fosstar"
                                    return (
                                        <StaggerItem key={p.id}>
                                            <Link href={`/programs/${p.slug}`} className="group block h-full">
                                                {/* Law of similarity: the homepage card recipe, reused verbatim.
                                                    Von Restorff: membership is the one ringed card. */}
                                                <div
                                                    className={
                                                        featured
                                                            ? "relative h-full rounded-lg border border-primary/40 bg-card p-5 ring-1 ring-primary/15 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md"
                                                            : "relative h-full rounded-lg border border-border bg-card p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                                                    }
                                                >
                                                    {featured && (
                                                        <span className="absolute right-4 top-4 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                                                            Start here
                                                        </span>
                                                    )}
                                                    <Image
                                                        src={p.logo}
                                                        unoptimized
                                                        alt={p.displayName}
                                                        width={100}
                                                        height={28}
                                                        className="h-7 w-auto object-contain mb-4"
                                                    />
                                                    <h2 className="font-display font-bold text-foreground text-lg mb-1.5">
                                                        {p.displayName}
                                                    </h2>
                                                    <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
                                                        {p.description}
                                                    </p>
                                                    <div className="flex items-center gap-1 mt-4 text-primary text-sm font-semibold group-hover:gap-2 transition-all">
                                                        Explore programme <ArrowRight className="h-3.5 w-3.5" />
                                                    </div>
                                                </div>
                                            </Link>
                                        </StaggerItem>
                                    )
                                })}
                            </StaggerGroup>
                        </div>
                    ))}
                </div>
            </section>

            {/* ══ STRATEGY ═════════════════════════════════════ */}
            <section className="w-full section-shell bg-muted/60 border-y border-border">
                <div className="app-container">
                    <div className="grid lg:grid-cols-2 gap-12 items-center">
                        <div>
                            <p className="eyebrow mb-2">How it fits together</p>
                            <h2 className="font-display text-3xl sm:text-4xl font-bold text-foreground mb-5 leading-tight">
                                One strategy,<br />every layer of society.
                            </h2>
                            <p className="text-muted-foreground text-lg mb-8 leading-relaxed">
                                Every layer of society — from students and educators to government and
                                entrepreneurs — gets a programme designed for its stage of the open source journey.
                            </p>
                            <StaggerGroup
                                className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
                                gap={0.09}
                            >
                                {PILLARS.map((item) => (
                                    <StaggerItem key={item.id} from="left">
                                        <div className="flex gap-4 p-4">
                                            <div className="h-6 w-6 rounded-full bg-primary/10 flex-shrink-0 flex items-center justify-center mt-1">
                                                <div className="h-2 w-2 rounded-full bg-primary" />
                                            </div>
                                            <div>
                                                <h3 className="font-display font-bold text-foreground">{item.label}</h3>
                                                <p className="text-sm text-muted-foreground mt-0.5">{item.tagline}</p>
                                            </div>
                                        </div>
                                    </StaggerItem>
                                ))}
                            </StaggerGroup>
                        </div>

                        <div className="relative rounded-lg overflow-hidden border border-border">
                            <Image
                                src="/stock/collaboration.jpg"
                                alt="Community collaboration"
                                width={1000}
                                height={800}
                                className="object-cover w-full h-[480px]"
                            />
                            <div className="absolute bottom-0 left-0 right-0 bg-background/90 p-6">
                                <p className="font-display text-lg font-bold text-foreground text-balance">
                                    Building digital sovereignty for Andhra Pradesh
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ══ OUR TEAM ═════════════════════════════════════ */}
            <section className="w-full section-shell bg-background">
                <div className="app-container">
                    <div className="mb-10 max-w-xl">
                        <p className="eyebrow mb-2">Our Team</p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold text-foreground leading-tight">
                            Campus contributors driving our programmes.
                        </h2>
                    </div>

                    <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" gap={0.07}>
                        {team.map((member) => (
                            <StaggerItem key={member.name}>
                                <div className="h-full rounded-lg border border-border bg-card p-5 text-center">
                                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-base font-bold text-primary">
                                        {member.name
                                            .split(" ")
                                            .map((n) => n[0])
                                            .join("")
                                            .slice(0, 2)}
                                    </div>
                                    <h3 className="font-display font-bold text-foreground text-[1.05rem]">{member.name}</h3>
                                    <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{member.affiliation}</p>
                                </div>
                            </StaggerItem>
                        ))}
                    </StaggerGroup>
                </div>
            </section>
        </div>
    )
}
