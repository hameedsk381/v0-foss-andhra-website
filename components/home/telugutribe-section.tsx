import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"

export function TeluguTribeSection() {
  return (
    <section className="w-full border-b border-border bg-[#F5F3EE] py-16 text-[#0E0E0E] sm:py-20" aria-labelledby="telugutribe-heading">
      <div className="app-container grid items-center gap-8 lg:grid-cols-[1fr_auto]">
        <div>
          <Image src="/telugutribe/logo-on-light.svg" alt="TeluguTribe" width={180} height={46} unoptimized className="h-10 w-auto" />
          <h2 id="telugutribe-heading" className="mt-5 max-w-2xl font-display text-3xl font-bold leading-tight text-balance text-[#0E0E0E] sm:text-4xl">
            Our project for Telugu events and clubs
          </h2>
          <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-[#0E0E0E]/75">
            Find something to do in Vijayawada, Hyderabad or Dallas, book a spot and show up. Or start a club of your own.
          </p>
        </div>
        <div className="flex flex-col items-start gap-x-6 gap-y-2 sm:flex-row sm:items-center">
          <a href="https://telugutribe.com" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#C82606] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B41E04]">
            Visit telugutribe.com <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
          <Link href="/telugutribe" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#C82606] underline-offset-4 hover:underline">
            Learn more <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}
