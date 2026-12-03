"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  User,
  FileText,
  CreditCard,
  LogOut,
  Bell,
  Menu,
  X,
  Settings,
  Award,
  Briefcase,
  GraduationCap,
  MessagesSquare,
  UsersRound,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { signOut, useSession } from "next-auth/react"

const groups = [
  { label: "Community", items: [
    { href: "/member", label: "Dashboard", icon: LayoutDashboard },
    { href: "/member/chat", label: "Chat", icon: MessagesSquare },
    { href: "/member/notifications", label: "Notifications", icon: Bell },
  ] },
  { label: "Opportunities", items: [
    { href: "/member/resources", label: "Resources", icon: FileText },
    { href: "/member/applications", label: "My applications", icon: Briefcase },
    { href: "/member/internships", label: "My internships", icon: GraduationCap },
    { href: "/member/certificates", label: "Certificates", icon: Award },
  ] },
  { label: "Account", items: [
    { href: "/member/membership", label: "Membership", icon: CreditCard },
    { href: "/member/profile", label: "Profile", icon: User },
    { href: "/member/settings", label: "Settings", icon: Settings },
  ] },
]

const mentorItem = { href: "/member/internships/mentor", label: "Mentor workspace", icon: UsersRound }

export function MemberResponsiveSidebar({ isMentor = false, isStaff = false }: { isMentor?: boolean; isStaff?: boolean }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const pathname = usePathname()
  const { data: session } = useSession()
  const [unread, setUnread] = useState(0)
  const [chatUnread, setChatUnread] = useState(0)
  const navigation = groups.map((group) => ({
    ...group,
    items: group.items.flatMap((item) => {
      if (isMentor && item.href === "/member/internships") return [item, mentorItem]
      if (isStaff && item.href === "/member/profile") return [item, { href: "/member/hr", label: "Staff workspace", icon: Briefcase }]
      return [item]
    }),
  }))
  const items = navigation.flatMap((group) => group.items)
  const activeHref = items.reduce((active, item) => {
    const matches = pathname === item.href || (item.href !== "/member" && pathname.startsWith(`${item.href}/`))
    return matches && item.href.length > active.length ? item.href : active
  }, "")

  // Unread badges for Notifications and Chat; refreshed on navigation and every 30s.
  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      fetch("/api/notifications")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d?.data) setUnread(d.data.unreadCount ?? 0)
        })
        .catch(() => undefined)
      fetch("/api/chat/unread")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d?.data) setChatUnread(d.data.unread ?? 0)
        })
        .catch(() => undefined)
    }
    refresh()
    const t = window.setInterval(() => document.visibilityState === "visible" && refresh(), 30000)
    return () => {
      cancelled = true
      window.clearInterval(t)
    }
  }, [pathname])

  const badgeFor = (href: string) =>
    href === "/member/notifications" ? unread : href === "/member/chat" && !pathname.startsWith("/member/chat") ? chatUnread : 0

  useEffect(() => {
    setIsMobileMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileMenuOpen(false)
      }
    }
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  const currentLabel = items.find((item) => item.href === activeHref)?.label ?? "Member portal"
  const navigationContent = (
    <>
      <nav aria-label="Member portal" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-4">
        {navigation.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <p aria-hidden="true" className="mb-1 px-3 text-xs font-semibold text-muted-foreground">{group.label}</p>
            {group.items.map(({ href, label, icon: Icon }) => {
              const count = badgeFor(href)
              return (
                <Link key={href} href={href} onClick={() => setIsMobileMenuOpen(false)}
                  aria-current={activeHref === href ? "page" : undefined}
                  className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                    activeHref === href ? "bg-primary/10 font-semibold text-primary" : "text-foreground hover:bg-muted")}>
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                  {count > 0 && <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                    <span className="sr-only"> unread </span>{count > 99 ? "99+" : count}
                  </span>}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t p-3">
        <div className="mb-2 flex min-w-0 items-center gap-2 px-2">
          <User aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
          <p className="truncate text-sm font-medium">{session?.user?.name}</p>
        </div>
        <Button type="button" variant="ghost" className="min-h-11 w-full justify-start gap-2"
          onClick={() => signOut({ callbackUrl: "/login" })}>
          <LogOut aria-hidden="true" className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </>
  )

  return (
    <>
      <div className="flex h-14 items-center gap-2 border-b bg-card px-3 lg:hidden">
        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Open member menu">
              <Menu aria-hidden="true" className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="flex h-dvh w-full max-w-none flex-col gap-0 bg-card p-0 sm:max-w-sm lg:hidden">
            <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b px-4">
              <SheetTitle className="text-primary">Member portal</SheetTitle>
              <SheetDescription className="sr-only">Navigate your FOSS Andhra member account.</SheetDescription>
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Close member menu" onClick={() => setIsMobileMenuOpen(false)}>
                <X aria-hidden="true" className="h-5 w-5" />
              </Button>
            </div>
            {navigationContent}
          </SheetContent>
        </Sheet>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{currentLabel}</span>
        <Button asChild variant="ghost" size="icon" className="relative h-11 w-11 shrink-0" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Link href="/member/notifications">
            <Bell aria-hidden="true" className="h-5 w-5" />
            {unread > 0 && <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />}
          </Link>
        </Button>
      </div>
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card lg:flex">
        <div className="shrink-0 border-b px-5 py-4">
          <Link href="/member" className="inline-flex min-h-11 flex-col justify-center rounded-sm">
            <span className="font-semibold text-primary">Member portal</span>
            <span className="text-xs text-muted-foreground">FOSS Andhra</span>
          </Link>
        </div>
        {navigationContent}
      </aside>
    </>
  )
}
