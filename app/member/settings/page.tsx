"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PushSubscription } from "@/components/push-subscription"
import { Bell } from "lucide-react"
import { MemberPageHeading } from "@/components/member/page-heading"
import { ChangePasswordModal } from "@/components/member/change-password-modal"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"

interface NotificationPreferences {
  eventReminders: boolean
  newBlogPosts: boolean
  membershipUpdates: boolean
}

const DEFAULT_PREFERENCES: NotificationPreferences = {
  eventReminders: true,
  newBlogPosts: true,
  membershipUpdates: true,
}

export default function MemberSettingsPage() {
  const { toast } = useToast()
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    fetchPreferences()
  }, [])

  const fetchPreferences = async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const res = await fetch("/api/member/preferences")
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error("Preferences request failed")
      setPreferences({ ...DEFAULT_PREFERENCES, ...data.data })
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }

  const savePreferences = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/member/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save preferences")
      }

      toast({
        title: "Preferences Saved",
        description: "Your notification preferences were updated successfully.",
      })
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save preferences",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <MemberPageHeading title="Settings" description="Manage your account security and notification preferences." />
      <div className="max-w-3xl space-y-4">
        <Card>
          <CardHeader><CardTitle>Account security</CardTitle></CardHeader>
          <CardContent><ChangePasswordModal /></CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Push Notifications
            </CardTitle>
            <CardDescription>
              Enable push notifications to stay updated with events, blog posts, and important announcements
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-medium">Browser Notifications</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">Receive notifications even when the app is closed</p>
              </div>
              <PushSubscription />
            </div>
          </CardContent>
        </Card>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Notification Preferences</CardTitle>
            <CardDescription>Choose what types of notifications you want to receive</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadError && <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">We couldn’t load your preferences.</p>
              <Button variant="outline" onClick={() => void fetchPreferences()}>Try again</Button>
            </div>}
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="pref-events" className="font-medium">Event Reminders</Label>
                <p className="text-sm text-gray-500">Get notified about upcoming events</p>
              </div>
              <Switch
                id="pref-events"
                checked={preferences.eventReminders}
                disabled={loading || loadError || saving}
                onCheckedChange={(checked) =>
                  setPreferences((prev) => ({ ...prev, eventReminders: Boolean(checked) }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="pref-blog" className="font-medium">New Blog Posts</Label>
                <p className="text-sm text-gray-500">Notifications for new blog content</p>
              </div>
              <Switch
                id="pref-blog"
                checked={preferences.newBlogPosts}
                disabled={loading || loadError || saving}
                onCheckedChange={(checked) =>
                  setPreferences((prev) => ({ ...prev, newBlogPosts: Boolean(checked) }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="pref-membership" className="font-medium">Membership Updates</Label>
                <p className="text-sm text-gray-500">Important membership information</p>
              </div>
              <Switch
                id="pref-membership"
                checked={preferences.membershipUpdates}
                disabled={loading || loadError || saving}
                onCheckedChange={(checked) =>
                  setPreferences((prev) => ({ ...prev, membershipUpdates: Boolean(checked) }))
                }
              />
            </div>

            <div className="pt-2">
              <Button onClick={savePreferences} disabled={loading || loadError || saving}>
                {saving ? "Saving..." : "Save Preferences"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
