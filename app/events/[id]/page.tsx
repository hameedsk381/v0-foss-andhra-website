import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import EventDetails from "./event-details"

export const dynamic = "force-dynamic"

function getEvent(id: string) {
  return prisma.event.findUnique({ where: { id } })
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const event = await getEvent(params.id)
  if (!event) return { title: "Event not found" }

  return {
    title: event.title,
    description: event.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160),
    alternates: { canonical: `/events/${event.id}` },
  }
}

export default async function EventPage({ params }: { params: { id: string } }) {
  const event = await getEvent(params.id)
  if (!event) notFound()

  const { createdBy, createdAt, updatedAt, ...publicEvent } = event
  return <EventDetails event={{
    ...publicEvent,
    date: event.date.toISOString(),
    endDate: event.endDate?.toISOString() ?? null,
  }} />
}
