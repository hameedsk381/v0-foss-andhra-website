"use client"

import { useCallback, useEffect, useState } from "react"
import { Archive, Hash, Plus, Send, Trash2, UserMinus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

interface Channel {
  id: string
  slug: string
  name: string
  description: string | null
  isPublic: boolean
  domain: string | null
  archived: boolean
  _count: { ChatMember: number; ChatMessage: number }
}

interface ChannelMember {
  id: string
  role: string
  joinedAt: string
  Member: { id: string; name: string; email: string; membershipId: string; status: string }
}

interface Message {
  id: string
  authorName: string
  isTeam: boolean
  body: string
  deleted: boolean
  createdAt: string
}

const emptyNew = { name: "", description: "", isPublic: false, domain: "" }

export default function AdminChatPage() {
  const { toast } = useToast()
  const [channels, setChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [members, setMembers] = useState<ChannelMember[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [identifiers, setIdentifiers] = useState("")
  const [post, setPost] = useState("")
  const [busy, setBusy] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [newForm, setNewForm] = useState(emptyNew)
  const [settings, setSettings] = useState({ description: "", domain: "", isPublic: false })

  const selected = channels.find((c) => c.id === selectedId) ?? null

  const api = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.success === false) throw new Error(data.error || "Request failed")
    return data
  }

  const fail = (e: unknown) =>
    toast({ title: "Error", description: e instanceof Error ? e.message : "Request failed", variant: "destructive" })

  const loadChannels = useCallback(async () => {
    try {
      const d = await fetch("/api/admin/chat/channels").then((r) => r.json())
      setChannels(d.data ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadChannels()
  }, [loadChannels])

  useEffect(() => {
    if (!selectedId && channels.length > 0) setSelectedId(channels[0].id)
  }, [channels, selectedId])

  const loadSelected = useCallback(async (id: string) => {
    const [m, msg] = await Promise.all([
      fetch(`/api/admin/chat/channels/${id}/members`).then((r) => r.json()),
      fetch(`/api/admin/chat/channels/${id}/messages`).then((r) => r.json()),
    ])
    setMembers(m.data ?? [])
    setMessages(msg.data?.messages ?? [])
  }, [])

  useEffect(() => {
    if (!selectedId) return
    loadSelected(selectedId)
  }, [selectedId, loadSelected])

  useEffect(() => {
    if (selected) setSettings({ description: selected.description ?? "", domain: selected.domain ?? "", isPublic: selected.isPublic })
  }, [selected])

  const createChannel = async () => {
    setBusy(true)
    try {
      const d = await api("/api/admin/chat/channels", { method: "POST", body: JSON.stringify(newForm) })
      setNewOpen(false)
      setNewForm(emptyNew)
      await loadChannels()
      setSelectedId(d.data.id)
      toast({ title: "Channel created", description: `#${d.data.name}` })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const addMembers = async () => {
    if (!selected || !identifiers.trim()) return
    setBusy(true)
    try {
      const d = await api(`/api/admin/chat/channels/${selected.id}/members`, {
        method: "POST",
        body: JSON.stringify({ identifiers }),
      })
      setIdentifiers("")
      toast({
        title: `Added ${d.data.added} member(s)`,
        description: d.data.notFound.length ? `Not found: ${d.data.notFound.join(", ")}` : undefined,
      })
      await Promise.all([loadSelected(selected.id), loadChannels()])
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const removeMember = async (m: ChannelMember) => {
    if (!selected || !confirm(`Remove ${m.Member.name} from #${selected.name}?`)) return
    try {
      await api(`/api/admin/chat/channels/${selected.id}/members?memberId=${m.Member.id}`, { method: "DELETE" })
      setMembers((prev) => prev.filter((x) => x.id !== m.id))
      loadChannels()
    } catch (e) {
      fail(e)
    }
  }

  const postMessage = async () => {
    if (!selected || !post.trim()) return
    setBusy(true)
    try {
      await api(`/api/admin/chat/channels/${selected.id}/messages`, { method: "POST", body: JSON.stringify({ body: post }) })
      setPost("")
      await loadSelected(selected.id)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const deleteMessage = async (m: Message) => {
    if (!confirm("Remove this message for everyone?")) return
    try {
      await api(`/api/admin/chat/messages/${m.id}`, { method: "DELETE" })
      setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, deleted: true } : x)))
    } catch (e) {
      fail(e)
    }
  }

  const saveSettings = async (extra?: Partial<{ archived: boolean }>) => {
    if (!selected) return
    setBusy(true)
    try {
      await api(`/api/admin/chat/channels/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...settings, domain: settings.domain || null, ...extra }),
      })
      toast({ title: "Channel updated" })
      await loadChannels()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const deleteChannel = async () => {
    if (!selected || !confirm(`Permanently delete #${selected.name} and all its messages? This cannot be undone.`)) return
    try {
      await api(`/api/admin/chat/channels/${selected.id}`, { method: "DELETE" })
      setSelectedId(null)
      await loadChannels()
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Member Chat</h1>
          <p className="text-muted-foreground">
            Channels for members and interns. Direct messages between members are private and not shown here.
          </p>
        </div>
        <Button onClick={() => setNewOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> New channel
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <Card>
          <CardContent className="space-y-1 p-2">
            {loading ? (
              <p className="p-4 text-sm text-muted-foreground">Loading...</p>
            ) : channels.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No channels yet.</p>
            ) : (
              channels.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm",
                    c.id === selectedId ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted",
                    c.archived && "opacity-60",
                  )}
                >
                  <Hash className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {c.isPublic ? (
                    <Badge variant="secondary">All</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">{c._count.ChatMember}</span>
                  )}
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {selected && (
          <Card>
            <CardContent className="p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold">#{selected.name}</h2>
                {selected.isPublic && <Badge>All active members</Badge>}
                {selected.domain && <Badge variant="secondary">Auto-adds {selected.domain} interns</Badge>}
                {selected.archived && <Badge variant="outline">Archived</Badge>}
              </div>
              <Tabs defaultValue="messages">
                <TabsList>
                  <TabsTrigger value="messages">Messages</TabsTrigger>
                  <TabsTrigger value="members">Members ({selected.isPublic ? "all" : members.length})</TabsTrigger>
                  <TabsTrigger value="settings">Settings</TabsTrigger>
                </TabsList>

                <TabsContent value="messages" className="mt-4 space-y-3">
                  <div className="max-h-[50vh] space-y-2 overflow-y-auto rounded-md border p-3">
                    {messages.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No messages yet.</p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className="group flex items-start justify-between gap-2 text-sm">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">
                              <span className={cn("font-medium", m.isTeam ? "text-primary" : "text-foreground")}>{m.authorName}</span> ·{" "}
                              {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                            </p>
                            <p className={cn("whitespace-pre-wrap break-words", m.deleted && "italic text-muted-foreground line-through")}>
                              {m.body}
                            </p>
                          </div>
                          {!m.deleted && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="shrink-0 text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100"
                              onClick={() => deleteMessage(m)}
                              title="Remove message"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  {!selected.archived && (
                    <div className="flex items-end gap-2">
                      <Textarea
                        rows={2}
                        value={post}
                        onChange={(e) => setPost(e.target.value)}
                        placeholder={`Post to #${selected.name} as the FOSS Andhra Team`}
                      />
                      <Button onClick={postMessage} disabled={!post.trim() || busy}>
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="members" className="mt-4 space-y-4">
                  {selected.isPublic && (
                    <p className="rounded-md bg-muted p-3 text-sm">
                      This channel is open to every active member. People listed below have opened it.
                    </p>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="add-ids">Add members</Label>
                    <Textarea
                      id="add-ids"
                      rows={2}
                      value={identifiers}
                      onChange={(e) => setIdentifiers(e.target.value)}
                      placeholder="Emails or membership IDs, separated by commas or new lines"
                    />
                    <Button size="sm" onClick={addMembers} disabled={!identifiers.trim() || busy}>
                      Add
                    </Button>
                  </div>
                  <ul className="divide-y rounded-md border">
                    {members.length === 0 ? (
                      <li className="p-3 text-sm text-muted-foreground">No members yet.</li>
                    ) : (
                      members.map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium">{m.Member.name}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {m.Member.email} · {m.Member.membershipId}
                              {m.Member.status !== "active" ? ` · ${m.Member.status}` : ""}
                            </p>
                          </div>
                          <Button size="sm" variant="ghost" onClick={() => removeMember(m)} title="Remove from channel">
                            <UserMinus className="h-4 w-4" />
                          </Button>
                        </li>
                      ))
                    )}
                  </ul>
                </TabsContent>

                <TabsContent value="settings" className="mt-4 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch-desc">Description</Label>
                    <Input
                      id="ch-desc"
                      value={settings.description}
                      onChange={(e) => setSettings((s) => ({ ...s, description: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ch-domain">Internship domain (auto-add accepted interns)</Label>
                    <Input
                      id="ch-domain"
                      value={settings.domain}
                      onChange={(e) => setSettings((s) => ({ ...s, domain: e.target.value }))}
                      placeholder="e.g. DevOps — must match the opening's team/department"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={settings.isPublic}
                      onChange={(e) => setSettings((s) => ({ ...s, isPublic: e.target.checked }))}
                    />
                    Open to all active members
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => saveSettings()} disabled={busy}>
                      Save
                    </Button>
                    <Button variant="outline" onClick={() => saveSettings({ archived: !selected.archived })} disabled={busy}>
                      <Archive className="mr-2 h-4 w-4" /> {selected.archived ? "Unarchive" : "Archive"}
                    </Button>
                    {selected.slug !== "general" && (
                      <Button variant="outline" className="text-red-600" onClick={deleteChannel}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </Button>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New channel</DialogTitle>
            <DialogDescription>Private channels are only visible to the members you add.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="nc-name">Name *</Label>
              <Input
                id="nc-name"
                value={newForm.name}
                onChange={(e) => setNewForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. devops-batch-1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nc-desc">Description</Label>
              <Input id="nc-desc" value={newForm.description} onChange={(e) => setNewForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nc-domain">Internship domain (optional)</Label>
              <Input
                id="nc-domain"
                value={newForm.domain}
                onChange={(e) => setNewForm((f) => ({ ...f, domain: e.target.value }))}
                placeholder="Auto-add interns who accept, e.g. DevOps"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={newForm.isPublic}
                onChange={(e) => setNewForm((f) => ({ ...f, isPublic: e.target.checked }))}
              />
              Open to all active members
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createChannel} disabled={newForm.name.trim().length < 2 || busy}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
