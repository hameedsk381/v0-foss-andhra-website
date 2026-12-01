"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Archive, Hash, Lock, Plus, Search, Send, Trash2, UserMinus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { useAdminPermissions } from "@/components/admin/permissions"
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
  const { canEdit, canDelete } = useAdminPermissions()
  const { toast } = useToast()
  const [channels, setChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [channelQuery, setChannelQuery] = useState("")
  const [channelFilter, setChannelFilter] = useState("active")
  const [rosterQuery, setRosterQuery] = useState("")
  const [listError, setListError] = useState("")
  const [detailError, setDetailError] = useState("")
  const [detailLoading, setDetailLoading] = useState(false)
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; action: () => Promise<void> } | null>(null)
  const selection = useRef({ id: null as string | null, version: 0 })
  const detailRequest = useRef<AbortController | null>(null)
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

  const api = useCallback(async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.success === false) throw new Error(data.error || "Request failed")
    return data
  }, [])

  const fail = (e: unknown) =>
    toast({ title: "Error", description: e instanceof Error ? e.message : "Request failed", variant: "destructive" })

  const chooseChannel = useCallback((id: string | null) => {
    if (id === selection.current.id) return
    detailRequest.current?.abort()
    selection.current = { id, version: selection.current.version + 1 }
    setSelectedId(id)
    setMessages([])
    setMembers([])
    setIdentifiers("")
    setPost("")
    setRosterQuery("")
    setDetailError("")
    setDetailLoading(!!id)
    setConfirmation(null)
  }, [])

  const loadChannels = useCallback(async () => {
    try {
      const d = await api("/api/admin/chat/channels")
      setChannels(d.data ?? [])
      setListError("")
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Could not load channels")
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadChannels()
  }, [loadChannels])

  useEffect(() => {
    if (!selectedId && channels.length > 0) chooseChannel(channels[0].id)
  }, [channels, selectedId, chooseChannel])

  const loadSelected = useCallback(async (id: string) => {
    if (selection.current.id !== id) return
    detailRequest.current?.abort()
    const controller = new AbortController()
    detailRequest.current = controller
    setDetailLoading(true)
    setDetailError("")
    try {
      const init = { signal: controller.signal }
      const [roster, history] = await Promise.all([
        api(`/api/admin/chat/channels/${id}/members`, init),
        api(`/api/admin/chat/channels/${id}/messages`, init),
      ])
      if (controller.signal.aborted) return
      setMembers(roster.data)
      setMessages(history.data.messages)
    } catch (error) {
      if (!controller.signal.aborted) setDetailError(error instanceof Error ? error.message : "Could not load channel")
    } finally {
      if (!controller.signal.aborted) setDetailLoading(false)
    }
  }, [api])

  useEffect(() => {
    if (!selectedId) return
    void loadSelected(selectedId)
    return () => detailRequest.current?.abort()
  }, [selectedId, loadSelected])

  useEffect(() => {
    if (selected) setSettings({ description: selected.description ?? "", domain: selected.domain ?? "", isPublic: selected.isPublic })
  }, [selected?.id, selected?.description, selected?.domain, selected?.isPublic])

  const createChannel = async () => {
    setBusy(true)
    try {
      const d = await api("/api/admin/chat/channels", { method: "POST", body: JSON.stringify(newForm) })
      setNewOpen(false)
      setNewForm(emptyNew)
      await loadChannels()
      setChannelFilter("active")
      setChannelQuery("")
      chooseChannel(d.data.id)
      toast({ title: "Channel created", description: `#${d.data.name}` })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const addMembers = async () => {
    if (!selected || !identifiers.trim()) return
    const view = selection.current.version
    setBusy(true)
    try {
      const d = await api(`/api/admin/chat/channels/${selected.id}/members`, {
        method: "POST",
        body: JSON.stringify({ identifiers }),
      })
      if (selection.current.version === view) setIdentifiers(d.data.notFound.join("\n"))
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
    if (!selected) return
    const view = selection.current.version
    try {
      await api(`/api/admin/chat/channels/${selected.id}/members?memberId=${m.Member.id}`, { method: "DELETE" })
      if (selection.current.version === view) setMembers((prev) => prev.filter((x) => x.id !== m.id))
      loadChannels()
    } catch (e) {
      fail(e)
    }
  }

  const postMessage = async () => {
    if (!selected || !post.trim()) return
    const view = selection.current.version
    setBusy(true)
    try {
      await api(`/api/admin/chat/channels/${selected.id}/messages`, { method: "POST", body: JSON.stringify({ body: post }) })
      if (selection.current.version === view) setPost((current) => current === post ? "" : current)
      toast({ title: `Posted to #${selected.name}` })
      await Promise.all([loadSelected(selected.id), loadChannels()])
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const deleteMessage = async (m: Message) => {
    const view = selection.current.version
    try {
      await api(`/api/admin/chat/messages/${m.id}`, { method: "DELETE" })
      if (selection.current.version === view) setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, deleted: true } : x)))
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
        body: JSON.stringify(extra ?? { ...settings, domain: settings.domain || null }),
      })
      toast({ title: "Channel updated" })
      await Promise.all([loadChannels(), loadSelected(selected.id)])
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const deleteChannel = async () => {
    if (!selected) return
    const view = selection.current.version
    try {
      await api(`/api/admin/chat/channels/${selected.id}`, { method: "DELETE" })
      await loadChannels()
      if (selection.current.version === view) chooseChannel(null)
      toast({ title: "Channel deleted" })
    } catch (e) {
      fail(e)
    }
  }

  const filteredChannels = channels.filter((channel) => {
    const query = channelQuery.trim().toLowerCase().replace(/^#/, "")
    return (channelFilter === "all" || channel.archived === (channelFilter === "archived"))
      && [channel.name, channel.description, channel.domain].some((value) => value?.toLowerCase().includes(query))
  })
  const filteredMembers = members.filter(({ Member }) =>
    [Member.name, Member.email, Member.membershipId].some((value) => value.toLowerCase().includes(rosterQuery.trim().toLowerCase())),
  )
  const settingsChanged = !!selected && (
    settings.description !== (selected.description ?? "") || settings.domain !== (selected.domain ?? "") || settings.isPublic !== selected.isPublic
  )

  async function runConfirmation() {
    if (!confirmation || busy) return
    setBusy(true)
    try {
      await confirmation.action()
      setConfirmation(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Member Chat</h1>
          <p className="text-muted-foreground">
            {canEdit ? "Manage member channels, post team announcements, and moderate discussions." : "Read channel history and see who has access."} Member direct messages stay private.
          </p>
        </div>
        {canEdit && <Button onClick={() => setNewOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> New channel
        </Button>}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="border-border bg-background text-foreground">
          <CardContent className="space-y-3 p-3">
            <h2 className="px-2 text-sm font-semibold text-muted-foreground">Channels</h2>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <Input aria-label="Find a channel" placeholder="Find a channel" value={channelQuery} onChange={(event) => setChannelQuery(event.target.value)} className="border-input bg-card pl-9 text-foreground placeholder:text-muted-foreground" />
            </div>
            <Label htmlFor="channel-filter" className="sr-only">Channel status</Label>
            <select id="channel-filter" value={channelFilter} onChange={(event) => setChannelFilter(event.target.value)} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground">
              <option value="active">Active channels</option>
              <option value="archived">Archived channels</option>
              <option value="all">All channels</option>
            </select>
            {listError && <div role="alert" className="space-y-2 p-2 text-sm"><p>{listError}</p><Button size="sm" variant="secondary" onClick={loadChannels}>Retry</Button></div>}
            <div className="max-h-64 space-y-1 overflow-y-auto xl:max-h-[60vh]">
            {loading ? (
              <p role="status" className="p-3 text-sm text-muted-foreground">Loading channels…</p>
            ) : filteredChannels.length === 0 ? (
              !listError && <p className="p-3 text-sm text-muted-foreground">{channels.length ? "No matching channels." : "No channels yet."}</p>
            ) : (
              filteredChannels.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => chooseChannel(c.id)}
                  aria-current={c.id === selectedId ? "true" : undefined}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
                    c.id === selectedId ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted",
                  )}
                >
                  {c.archived ? <Archive className="h-4 w-4 shrink-0" /> : c.isPublic ? <Hash className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0" />}
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {c.isPublic ? (
                    <Badge variant="secondary">All</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">Private</span>
                  )}
                </button>
              ))
            )}
            </div>
          </CardContent>
        </Card>

        {selected && (
          <Card className="min-w-0">
            <CardContent className="p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold">#{selected.name}</h2>
                <Badge variant={selected.isPublic ? "default" : "secondary"}>{selected.isPublic ? "All active members" : "Private"}</Badge>
                {selected.domain && <Badge variant="secondary">Auto-adds {selected.domain} interns</Badge>}
                {selected.archived && <Badge variant="outline">Archived</Badge>}
              </div>
              {selected.description && <p className="mb-4 break-words text-sm text-muted-foreground">{selected.description}</p>}
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{selected._count.ChatMessage} messages</p>
                <Button size="sm" variant="outline" disabled={detailLoading || busy} onClick={() => loadSelected(selected.id)}>Refresh</Button>
              </div>
              {detailError && <p role="alert" className="mb-3 rounded-md border border-destructive/30 p-3 text-sm text-destructive">{detailError}</p>}
              <Tabs key={selected.id} defaultValue="messages">
                <TabsList className="h-auto min-h-11 max-w-full flex-wrap justify-start">
                  <TabsTrigger value="messages">Messages</TabsTrigger>
                  <TabsTrigger value="members">Members</TabsTrigger>
                  {canEdit && <TabsTrigger value="settings">Settings</TabsTrigger>}
                </TabsList>

                <TabsContent value="messages" className="mt-4 space-y-3">
                  <div className="max-h-[50vh] divide-y overflow-y-auto rounded-lg border px-3">
                    {detailLoading ? <p role="status" className="text-sm text-muted-foreground">Loading messages…</p> : messages.length === 0 ? (
                      !detailError && <p className="text-sm text-muted-foreground">No messages yet.</p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className="flex items-start justify-between gap-2 py-3 text-sm">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">
                              <span className={cn("font-medium", m.isTeam ? "text-primary" : "text-foreground")}>{m.authorName}</span> ·{" "}
                              {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                            </p>
                            <p className={cn("whitespace-pre-wrap break-words", m.deleted && "text-muted-foreground line-through")}>
                              {m.body}
                            </p>
                          </div>
                          {canEdit && !m.deleted && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-11 w-11 shrink-0 p-0 text-destructive"
                              aria-label={`Remove message by ${m.authorName}`}
                              disabled={busy}
                              onClick={() => setConfirmation({ title: "Remove message?", description: `This hides the message from members of #${selected.name}. Admins can still see it in channel history.`, action: () => deleteMessage(m) })}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  {canEdit && !selected.archived && (
                    <div className="space-y-2 rounded-lg border p-3">
                      <Label htmlFor="team-announcement">Post as FOSS Andhra Team</Label>
                      <Textarea
                        id="team-announcement"
                        maxLength={4000}
                        rows={2}
                        value={post}
                        onChange={(e) => setPost(e.target.value)}
                        placeholder={`Write a message for #${selected.name}`}
                      />
                      <Button onClick={postMessage} disabled={!post.trim() || busy || detailLoading || !!detailError}>
                        <Send className="mr-2 h-4 w-4" /> Post to channel
                      </Button>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="members" className="mt-4 space-y-4">
                  {selected.isPublic && (
                    <p className="rounded-md bg-muted p-3 text-sm">
                      Every active member can open this channel.{canEdit && " Add people explicitly if they should keep access after the channel becomes private."}
                    </p>
                  )}
                  {canEdit && <div className="space-y-2">
                    <Label htmlFor="add-ids">Add members</Label>
                    <Textarea
                      id="add-ids"
                      rows={2}
                      value={identifiers}
                      onChange={(e) => setIdentifiers(e.target.value)}
                      placeholder="Emails or membership IDs, separated by commas or new lines"
                    />
                    <Button size="sm" onClick={addMembers} disabled={!identifiers.trim() || busy}>
                      Add members
                    </Button>
                  </div>}
                  <Input aria-label="Search channel members" placeholder="Search by name, email or membership ID" value={rosterQuery} onChange={(event) => setRosterQuery(event.target.value)} />
                  <ul className="divide-y rounded-md border">
                    {detailLoading ? <li role="status" className="p-3 text-sm text-muted-foreground">Loading members…</li> : filteredMembers.length === 0 ? (
                      !detailError && <li className="p-3 text-sm text-muted-foreground">{rosterQuery.trim() ? "No matching members." : "No members yet."}</li>
                    ) : (
                      filteredMembers.map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium">{m.Member.name}</p>
                            <p className="text-xs text-muted-foreground">{m.role === "internship-auto" ? "Internship access" : m.role === "public-auto" ? "Automatic access" : m.role === "moderator" ? "Moderator" : "Explicit access"}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {m.Member.email} · {m.Member.membershipId}
                              {m.Member.status !== "active" ? ` · ${m.Member.status}` : ""}
                            </p>
                          </div>
                          {canEdit && m.role !== "public-auto" && m.role !== "internship-auto" && <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0" disabled={busy} aria-label={`Remove ${m.Member.name}`} onClick={() => setConfirmation({ title: `Remove ${m.Member.name}?`, description: selected.isPublic ? "This removes their explicit membership. They can still access the public channel while their FOSStar membership is active." : `This removes their explicit membership in #${selected.name}.`, action: () => removeMember(m) })}>
                            <UserMinus className="h-4 w-4" />
                          </Button>}
                        </li>
                      ))
                    )}
                  </ul>
                </TabsContent>

                {canEdit && <TabsContent value="settings" className="mt-4 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch-desc">Description</Label>
                    <Input
                      id="ch-desc"
                      maxLength={300}
                      value={settings.description}
                      onChange={(e) => setSettings((s) => ({ ...s, description: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ch-domain">Internship domain (auto-add accepted interns)</Label>
                    <Input
                      id="ch-domain"
                      maxLength={80}
                      value={settings.domain}
                      onChange={(e) => setSettings((s) => ({ ...s, domain: e.target.value }))}
                      placeholder="Match the opening’s team or department, for example DevOps"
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
                  {selected.isPublic && !settings.isPublic && <p className="text-sm text-muted-foreground">Members with explicit or qualifying internship access will retain access after you save.</p>}
                  <Button onClick={() => saveSettings()} disabled={busy || !settingsChanged}>Save settings</Button>
                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    <Button variant="outline" onClick={() => selected.archived ? void saveSettings({ archived: false }) : setConfirmation({ title: `Archive #${selected.name}?`, description: "Members will no longer see this channel. You can restore it from Archived channels.", action: () => saveSettings({ archived: true }) })} disabled={busy}>
                      <Archive className="mr-2 h-4 w-4" /> {selected.archived ? "Unarchive" : "Archive"}
                    </Button>
                    {canDelete && selected.slug !== "general" && (
                      <Button variant="outline" className="text-destructive" disabled={busy} onClick={() => setConfirmation({ title: `Delete #${selected.name}?`, description: "This permanently deletes the channel and all its messages.", action: deleteChannel })}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </Button>
                    )}
                  </div>
                </TabsContent>}
              </Tabs>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={!!confirmation} onOpenChange={(open) => { if (!open && !busy) setConfirmation(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmation?.title}</DialogTitle>
            <DialogDescription>{confirmation?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</Button>
            <Button variant="destructive" disabled={busy} onClick={runConfirmation}>{busy ? "Working…" : "Confirm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New channel</DialogTitle>
            <DialogDescription>Choose whether all active members can join or access is assigned.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="nc-name">Name *</Label>
              <Input
                id="nc-name"
                maxLength={60}
                value={newForm.name}
                onChange={(e) => setNewForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. devops-batch-1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nc-desc">Description</Label>
              <Input id="nc-desc" maxLength={300} value={newForm.description} onChange={(e) => setNewForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nc-domain">Internship domain (optional)</Label>
              <Input
                id="nc-domain"
                maxLength={80}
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
