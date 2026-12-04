"use client"

import { MemberPageHeading } from "@/components/member/page-heading"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Bell, CheckCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface Notification {
  id: string
  type: string
  title: string
  message: string
  link: string | null
  read: boolean
  createdAt: string
}

export default function NotificationsPage() {
  const router = useRouter()
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/notifications")
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to load notifications")
      setItems(data.data?.notifications ?? [])
      setError("")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load notifications")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const markRead = (body: Record<string, unknown>) =>
    fetch("/api/notifications", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => undefined)

  const markAll = async () => {
    await markRead({ markAll: true })
    setItems((prev) => prev.map((n) => ({ ...n, read: true })))
    router.refresh()
  }

  const open = async (n: Notification) => {
    if (!n.read) {
      await markRead({ notificationId: n.id })
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
    }
    if (!n.link?.startsWith("/")) return
    try {
      const destination = new URL(n.link, window.location.origin)
      if (destination.origin === window.location.origin) {
        router.push(destination.pathname + destination.search + destination.hash)
      }
    } catch {
      // Some older notifications have no valid destination.
    }
  }

  const unread = items.filter((n) => !n.read).length

  const routine = items.filter((item) => item.type === "internship_activity" || item.type === "internship_chat_activity")
  const routineIds = new Set(routine.map(({ id }) => id))
  const important = items.filter(({ id }) => !routineIds.has(id))
  const routineUnread = routine.filter(({ read }) => !read).length

  const renderNotifications = (notifications: Notification[]) => (
    <ul className="space-y-2">
      {notifications.map((n) => (
        <li key={n.id}>
          <button
            type="button"
            onClick={() => open(n)}
            className={cn(
              "w-full rounded-lg border p-4 text-left transition-colors hover:bg-muted/50",
              !n.read && "border-primary/40 bg-primary/5",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <p className={cn("text-sm", !n.read && "font-semibold")}>{n.title}</p>
              {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {new Date(n.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="space-y-6">
      <MemberPageHeading title="Notifications"
        description={loading ? "Loading your updates…" : error ? "Your updates couldn’t load." : unread > 0 ? `${unread} unread` : "You’re all caught up."}
        action={unread > 0 && (
          <Button variant="outline" className="min-h-11" onClick={markAll}>
            <CheckCheck className="mr-2 h-4 w-4" /> Mark all as read
          </Button>
        )}
      />

      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading...</p>
      ) : error ? (
        <p className="py-8 text-center text-sm text-red-600">{error}</p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 p-8 text-center">
            <Bell className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {important.length > 0 && renderNotifications(important)}
          {routine.length > 0 && (
            <details className="rounded-lg border bg-card p-3">
              <summary className="min-h-11 cursor-pointer px-1 py-3 text-sm font-semibold">
                Routine internship updates · {routine.length} total{routineUnread > 0 && ` · ${routineUnread} unread`}
              </summary>
              {renderNotifications(routine)}
            </details>
          )}
        </div>
      )}
    </div>
  )
}
