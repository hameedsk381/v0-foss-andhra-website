"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  User,
  Calendar,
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
import { cn } from "@/lib/utils"
import { useSession } from "next-auth/react"
import { signOut } from "next-auth/react"

const navItems = [
  { href: "/member", label: "Dashboard", icon: LayoutDashboard },
  { href: "/member/profile", label: "Profile", icon: User },
  { href: "/member/resources", label: "Resources", icon: FileText },
  { href: "/member/chat", label: "Chat", icon: MessagesSquare },
  { href: "/member/applications", label: "My Applications", icon: Briefcase },
  { href: "/member/internships", label: "My Internships", icon: GraduationCap },
  { href: "/member/notifications", label: "Notifications", icon: Bell },
  { href: "/member/certificates", label: "Certificates", icon: Award },
  { href: "/member/membership", label: "Membership", icon: CreditCard },
  { href: "/member/settings", label: "Settings", icon: Settings },
]

const mentorItem = { href: "/member/internships/mentor", label: "Mentor Workspace", icon: UsersRound }

export function MemberResponsiveSidebar({ isMentor = false }: { isMentor?: boolean }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const pathname = usePathname()
  const { data: session } = useSession()
  const [unread, setUnread] = useState(0)
  const [chatUnread, setChatUnread] = useState(0)
  const items = isMentor
    ? navItems.flatMap((item) => item.href === "/member/internships" ? [item, mentorItem] : [item])
    : navItems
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

  return (
    <>
      {/* Mobile Menu Button */}
      <div className="flex h-14 items-center gap-3 border-b bg-card px-3 lg:hidden">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="h-11 w-11"
          aria-label={isMobileMenuOpen ? "Close member menu" : "Open member menu"}
          aria-expanded={isMobileMenuOpen}
          aria-controls="member-navigation"
        >
          {isMobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </Button>
        <span className="font-semibold text-primary">Member Portal</span>
      </div>

      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close member menu"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        id="member-navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-dvh w-64 flex-col border-r bg-card motion-safe:transition-transform motion-safe:duration-300 lg:sticky lg:top-0 lg:visible lg:translate-x-0",
          isMobileMenuOpen ? "translate-x-0" : "invisible -translate-x-full"
        )}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b p-4">
          <div>
            <p className="text-lg font-semibold text-primary">Member Portal</p>
            <p className="text-xs text-muted-foreground">FOSS Andhra</p>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Close navigation" className="h-11 w-11 lg:hidden" onClick={() => setIsMobileMenuOpen(false)}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Navigation */}
        <nav aria-label="Member portal" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {items.map((item) => {
            const Icon = item.icon
            const isActive = activeHref === item.href

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-lg transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {badgeFor(item.href) > 0 && (
                  <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                    {badgeFor(item.href) > 99 ? "99+" : badgeFor(item.href)}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        {/* User Section */}
        <div className="shrink-0 border-t p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-primary/20 rounded-full flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{session?.user?.name}</p>
              <p className="truncate text-xs text-muted-foreground">{session?.user?.email}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full flex items-center gap-2"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </Button>
        </div>
      </aside>
    </>
  )
}

