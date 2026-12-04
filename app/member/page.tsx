"use client"

import { showsWorkspace, type MemberWorkspaces } from "@/lib/member/workspaces"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowRight, Calendar, CreditCard, Award, MessagesSquare, BookOpen, Briefcase, CheckCircle } from "lucide-react"
import { getOpportunityLink, getTierBenefits, isMembershipActive } from "@/lib/member/tiers"
import { Skeleton } from "@/components/skeleton-loader"
import { ActivityTimeline } from "@/components/member/activity-timeline"
import Link from "next/link"
import { ChangePasswordModal } from "@/components/member/change-password-modal"

interface DashboardResponse {
  workspaces: MemberWorkspaces
  upcomingEvent: { id: string; title: string; date: string } | null
  unreadCount: number
  member: {
    membershipId: string
    membershipType: string
    organization?: string | null
    designation?: string | null
    status: string
    expiryDate: string
    joinDate: string
  }
  stats: {
    eventsAttended: number
    eventsRegistered: number
    certificatesEarned: number
  }
  activities: Array<{
    id: string
    type: "membership" | "event" | "payment" | "certificate" | "notification"
    title: string
    description?: string
    date: string
    status?: "success" | "pending" | "failed"
  }>
}

export default function MemberDashboard() {
  const { data: session } = useSession()
  const [dashboardData, setDashboardData] = useState<DashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const memberId = session?.user?.email
  useEffect(() => {
    if (memberId) void fetchMemberDashboard()
  }, [memberId])

  async function fetchMemberDashboard() {
    setLoading(true)
    try {
      const response = await fetch("/api/member/dashboard")
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error("Dashboard request failed")
      setDashboardData(result.data)
    } catch {
      setDashboardData(null)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading your dashboard</span>
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    )
  }

  if (!dashboardData) {
    return <Card><CardContent className="space-y-3 p-6">
      <h1 className="text-2xl font-semibold">Dashboard unavailable</h1>
      <p role="alert" className="text-sm text-muted-foreground">We couldn’t load your membership details.</p>
      <Button onClick={() => void fetchMemberDashboard()}>Try again</Button>
    </CardContent></Card>
  }

  const { member, stats, activities, upcomingEvent, unreadCount } = dashboardData
  const tierInfo = getTierBenefits(member.membershipType)
  const opportunity = getOpportunityLink(member.membershipType)
  const daysUntilExpiry = Math.ceil((new Date(member.expiryDate).getTime() - Date.now()) / 86400000)
  const renewalDue = (member.status === "active" && daysUntilExpiry <= 30) || member.status === "expired"
  const active = isMembershipActive(member)
  const formatDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })
  const destinations = [
    { href: active ? "/member/chat" : "/member/membership", label: "Member chat", detail: active ? "Join community conversations" : "Requires an active membership", icon: MessagesSquare },
    { href: active ? "/member/resources" : "/member/membership", label: "Resources", detail: active ? "Find guides and member materials" : "Requires an active membership", icon: BookOpen },
    { href: "/member/applications", label: "My applications", detail: "Track interviews and offers", icon: Briefcase },
    { href: "/member/internships", label: "My internships", detail: "Log work and check in with your mentor", icon: Calendar },
    { href: "/member/internships/mentor", label: "Mentor workspace", detail: "Manage assigned interns and review submissions", icon: Briefcase },
    { href: "/member/hr", label: "Staff workspace", detail: "View attendance, leave, and staff documents", icon: Briefcase },
  ].filter((destination) => showsWorkspace(destination.href, dashboardData.workspaces))

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">Welcome back{session?.user?.name && `, ${session.user.name}`}</h1>
        <p className="text-sm text-muted-foreground">Manage your membership and find your community work.</p>
      </header>

      <section aria-labelledby="dashboard-membership" className="rounded-xl border border-primary/20 bg-primary/5 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-medium text-primary"><CreditCard aria-hidden="true" className="h-4 w-4" /> Membership</p>
            <h2 id="dashboard-membership" className="text-xl font-semibold">{tierInfo.label}</h2>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant={member.status === "active" ? "default" : "secondary"} className="capitalize">{member.status}</Badge>
              {daysUntilExpiry < 0 ? "Expired" : "Valid through"} {formatDate.format(new Date(member.expiryDate))}
            </p>
          </div>
          <Button asChild className="min-h-11 w-full gap-2 sm:w-auto">
            <Link href={renewalDue ? "/member/membership/renew" : "/member/membership"}>
              {renewalDue ? "Renew membership" : "View membership card"}<ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="dashboard-next" className="space-y-2 rounded-xl border bg-card p-4 sm:p-6">
        <h2 id="dashboard-next" className="text-lg font-semibold">What’s new</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <Link href={upcomingEvent ? `/events/${upcomingEvent.id}` : "/events"} className="rounded-lg border p-3 text-sm hover:bg-muted">
            <span className="block font-semibold">{upcomingEvent?.title ?? "Browse community events"}</span>
            {upcomingEvent && <span className="text-muted-foreground">{formatDate.format(new Date(upcomingEvent.date))}</span>}
          </Link>
          <Link href="/member/notifications" className="rounded-lg border p-3 text-sm hover:bg-muted">
            <span className="block font-semibold">Notifications</span>
            <span className="text-muted-foreground">{unreadCount ? `${unreadCount} unread` : "You’re caught up"}</span>
          </Link>
          {stats.certificatesEarned > 0 && <Link href="/member/certificates" className="rounded-lg border p-3 text-sm hover:bg-muted">
            <span className="block font-semibold">View your certificates</span>
            <span className="text-muted-foreground">{stats.certificatesEarned} earned</span>
          </Link>}
        </div>
      </section>

      <section aria-labelledby="dashboard-workspace" className="overflow-hidden rounded-xl border bg-card">
        <h2 id="dashboard-workspace" className="px-4 pt-4 text-lg font-semibold sm:px-6">Your workspace</h2>
        <div className="grid gap-1 p-2 sm:grid-cols-2 sm:p-3">
          {destinations.map(({ href, label, detail, icon: Icon }) => (
            <Link key={label} href={href} className="flex min-h-11 items-center gap-3 rounded-lg p-3 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-sm text-muted-foreground">{detail}</span>
              </span>
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="dashboard-participation" className="space-y-2 rounded-xl border bg-card p-4 sm:p-6">
          <h2 id="dashboard-participation" className="text-lg font-semibold">Participation</h2>
          <Link href="/events" className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg py-2 text-sm hover:text-primary">
            <span className="flex items-center gap-2 font-medium"><Calendar aria-hidden="true" className="h-4 w-4 text-primary" /> Events</span>
            <span className="text-muted-foreground">{stats.eventsAttended} attended · {stats.eventsRegistered} registered</span>
          </Link>
          <Link href="/member/certificates" className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border-t py-2 text-sm hover:text-primary">
            <span className="flex items-center gap-2 font-medium"><Award aria-hidden="true" className="h-4 w-4 text-primary" /> Certificates</span>
            <span className="text-muted-foreground">{stats.certificatesEarned} earned</span>
          </Link>
        </section>
        <section aria-labelledby="dashboard-benefits" className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
          <h2 id="dashboard-benefits" className="text-lg font-semibold">Membership benefits</h2>
          <ul className="space-y-2 text-sm">
            {tierInfo.benefits.map((benefit) => <li key={benefit} className="flex items-start gap-2">
              <CheckCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{benefit}
            </li>)}
          </ul>
          <Button asChild variant="outline" className="min-h-11"><Link href={opportunity.href}>Browse {opportunity.label.toLowerCase()}</Link></Button>
        </section>
      </div>

      <section aria-labelledby="dashboard-activity" className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
        <h2 id="dashboard-activity" className="text-lg font-semibold">Recent activity</h2>
        <ActivityTimeline activities={activities.map((activity) => ({ ...activity, date: new Date(activity.date) }))} />
      </section>
    </div>
  )
}
