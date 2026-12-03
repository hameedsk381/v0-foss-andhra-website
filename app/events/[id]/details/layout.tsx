import type { Metadata } from "next"
import type { ReactNode } from "react"

export function generateMetadata({ params }: { params: { id: string } }): Metadata {
  return { alternates: { canonical: `/events/${params.id}` } }
}

export default function EventDetailsLayout({ children }: { children: ReactNode }) {
  return children
}
