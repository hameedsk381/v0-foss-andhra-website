import type { Metadata } from "next"
import { Suspense, type ReactNode } from "react"
import { WorkspaceFocus } from "./workspace-focus"

export const metadata: Metadata = {
  manifest: "/internships.webmanifest",
  applicationName: "FOSS Andhra Internships",
}

export default function InternshipLayout({ children }: { children: ReactNode }) {
  return <><Suspense fallback={null}><WorkspaceFocus /></Suspense>{children}</>
}
