import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"

const SITE = "https://telugutribe.com"
const title = "TeluguTribe: find your tribe, every weekend"
const description =
  "TeluguTribe is the FOSS Andhra Foundation's platform for Telugu events and clubs. Find something to do, book a spot and show your QR ticket at the door."

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/telugutribe" },
  openGraph: {
    title,
    description,
    url: "https://fossap.in/telugutribe",
    images: [{ url: "/telugutribe/og.png", width: 1200, height: 630, alt: "TeluguTribe: find your tribe, every weekend" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/telugutribe/og.png"] },
}

/* TeluguTribe brand colours: ember on black, deeper ember on light surfaces. */
const EMBER_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#FF6A45] px-6 py-3 text-sm font-semibold text-[#0C0C0C] transition-colors hover:bg-[#ff825f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A45] focus-visible:ring-offset-2"
const H2 = "font-display text-3xl font-bold leading-tight text-foreground text-balance sm:text-4xl"
const TEXT_LINK = "inline-flex min-h-11 items-center gap-2 text-base font-semibold text-primary underline-offset-4 hover:underline"

const features = [
  ["Find events", "Runs, live music, workshops and festivals near you, or online from anywhere."],
  ["Join clubs", "Meet people from your own hometown and hear when your club plans its next event."],
  ["Join the crew", "Volunteer at events you care about, help at the door and earn crew badges."],
  ["Host your own", "Start a club, publish events, sell tickets and check people in with a QR scan."],
]

const steps = [
  ["Pick something", "Browse what is on this week by day, category or club."],
  ["Book your spot", "Free events are one tap. Paid events go through Razorpay and show their refund window before you pay."],
  ["Show your QR", "Your ticket lives on your phone. The host scans it at the door."],
]

const cities = [
  { name: "Vijayawada", href: `${SITE}/in/vijayawada` },
  { name: "Hyderabad", href: `${SITE}/in/hyderabad` },
  { name: "Dallas", href: `${SITE}/in/dallas` },
]

const screens = [
  { src: "/telugutribe/event-free.png", width: 780, height: 4766, alt: "TeluguTribe page for a sample free morning run, showing date, place and seats left" },
  { src: "/telugutribe/event-paid.png", width: 1170, height: 2532, alt: "TeluguTribe page for a sample paid music festival in dark mode" },
]

export default function TeluguTribePage() {
  return (
    <div className="flex flex-col">
      <section className="bg-[#0C0C0C] pt-12 text-center text-[#FAFAF6] sm:pt-20">
        <div className="app-container flex flex-col items-center">
          <Image src="/telugutribe/logo-on-dark.svg" alt="TeluguTribe" width={220} height={56} unoptimized className="h-12 w-auto" />
          <h1 className="mt-8 font-display text-[clamp(2.75rem,7vw,5.5rem)] font-bold leading-[1] tracking-[-0.03em] text-[#FAFAF6]">
            Find your tribe. <span className="block text-[#FF6A45]">Every weekend.</span>
          </h1>
          <p className="mt-6 max-w-[56ch] text-base leading-relaxed text-[#FAFAF6]/80">
            Events and clubs for Telugu people, from Vijayawada to Dallas. Book in your browser, with no app to download.
          </p>
          <div className="mt-8 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row">
            <a href={SITE} className={EMBER_BUTTON}>
              Open telugutribe.com <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a href={`${SITE}/for-hosts`} className="inline-flex min-h-11 items-center text-base font-semibold text-[#FAFAF6] underline-offset-4 hover:underline">
              Host an event
            </a>
          </div>

          <div className="mt-12 grid w-full max-w-2xl grid-cols-2 items-start gap-3 sm:gap-6">
            {screens.map((screen) => (
              <div key={screen.src} className="aspect-[9/16] overflow-hidden rounded-t-2xl border border-b-0 border-white/15">
                <Image {...screen} alt={screen.alt} sizes="(min-width: 672px) 324px, 50vw" className="h-auto w-full" />
              </div>
            ))}
          </div>
        </div>
      </section>
      <p className="app-container pt-3 text-center text-sm text-muted-foreground">Sample screens. The events shown are examples.</p>

      <section className="section-shell w-full">
        <div className="app-container">
          <h2 className={`${H2} max-w-2xl`}>What you can do on TeluguTribe</h2>
          <div className="mt-10 grid gap-x-12 md:grid-cols-2">
            {features.map(([name, text]) => (
              <div key={name} className="border-t border-border py-6">
                <h3 className="font-display text-base font-bold text-foreground">{name}</h3>
                <p className="mt-1 max-w-[52ch] text-base leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="site-section-cool section-shell w-full border-y border-border">
        <div className="app-container">
          <h2 className={`${H2} max-w-2xl`}>From “em plan?” to “I’m in”</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-3">
            {steps.map(([name, text], index) => (
              <li key={name} className="border-t border-border pt-5">
                <span className="font-display text-3xl font-bold text-primary" aria-hidden="true">{index + 1}</span>
                <h3 className="mt-2 font-display text-base font-bold text-foreground">{name}</h3>
                <p className="mt-1 text-base leading-relaxed text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section-shell w-full">
        <div className="app-container grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className={H2}>Running a club or a meetup?</h2>
            <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-muted-foreground">
              Bring your run club, workshop, reading circle or community meetup. Every host application is reviewed by a person. Once approved, you create a club and publish your first event.
            </p>
            <div className="mt-6 flex flex-col items-start gap-x-6 sm:flex-row">
              <a href={`${SITE}/host`} className="cta-primary">Apply to host <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
              <a href={`${SITE}/pricing`} className={TEXT_LINK}>Full pricing</a>
            </div>
          </div>
          <dl className="divide-y divide-border border-y border-border">
            {[
              ["Hosting, clubs, free events and check-in", "Free"],
              ["Platform fee on paid tickets, charged to hosts", "10%"],
              ["Payment processing on online payments, added for buyers", "About 2.36%"],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-6 py-5">
                <dt className="text-base text-muted-foreground">{label}</dt>
                <dd className="shrink-0 font-display text-base font-bold tabular-nums text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="site-section-cool section-shell w-full border-y border-border">
        <div className="app-container">
          <h2 className={H2}>See what’s on in your city</h2>
          <ul className="mt-8 grid gap-x-12 sm:grid-cols-3">
            {cities.map((city) => (
              <li key={city.name} className="border-t border-border">
                <a href={city.href} className="group flex items-center py-5 justify-between font-display text-xl font-bold text-foreground hover:text-primary">
                  {city.name} <ArrowRight className="h-5 w-5 text-primary transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="w-full bg-[#0C0C0C] py-20 text-center text-[#FAFAF6] sm:py-24">
        <div className="app-container flex flex-col items-center">
          <h2 className="max-w-3xl font-display text-3xl font-bold leading-tight text-balance text-[#FAFAF6] sm:text-4xl">
            Built by FOSS Andhra Foundation
          </h2>
          <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-[#FAFAF6]/80">
            TeluguTribe is our project: a non-profit community building technology for Telugu people.
          </p>
          <div className="mt-8 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row">
            <a href={SITE} className={EMBER_BUTTON}>Find your next plan</a>
            <Link href="/about" className="inline-flex min-h-11 items-center text-base font-semibold text-[#FAFAF6] underline-offset-4 hover:underline">
              About FOSS Andhra
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
