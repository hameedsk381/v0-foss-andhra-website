
import { Metadata } from "next"
import { getPublishedPrograms } from "@/lib/published-programs"
import ProgramsClient from "./ProgramsClient"

export const metadata: Metadata = {
    title: "Programs - FOSS Andhra",
    description:
        "Explore FOSS Andhra's flagship programs like FOSStar, FOSServe, FOSSync, FOSStorm, and more. Join our initiatives to promote open source.",
    keywords: "FOSS programs, open source initiatives, Andhra Pradesh tech programs, FOSStar, FOSServe, FOSSync",
    alternates: { canonical: "/programs" },
}

export const dynamic = "force-dynamic"

export default async function ProgramsPage() {
    return <ProgramsClient programs={await getPublishedPrograms()} />
}
