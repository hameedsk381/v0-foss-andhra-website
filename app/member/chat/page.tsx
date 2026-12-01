"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Hash, Loader2, MessageSquarePlus, Search, Send, Trash2, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface ChatItem {
  id: string
  kind: "channel" | "dm"
  name: string
  description: string | null
  isPublic: boolean
  memberCount: number
  unread: number
  lastMessageAt: string | null
}

interface Message {
  id: string
  memberId: string | null
  authorName: string
  isTeam: boolean
  mine: boolean
  body: string | null
  deleted: boolean
  createdAt: string
}

const MESSAGE_POLL_MS = 3000
const LIST_POLL_MS = 15000
const MAX_LENGTH = 4000

const timeLabel = (iso: string) => {
  const d = new Date(iso)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  return sameDay
    ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")

/** Appends new messages, replacing any with the same id (polling overlaps by one millisecond). */
function mergeMessages(prev: Message[], incoming: Message[]) {
  if (incoming.length === 0) return prev
  const byId = new Map(prev.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export default function MemberChatPage() {
  const [channels, setChannels] = useState<ChatItem[]>([])
  const [dms, setDms] = useState<ChatItem[]>([])
  const [listError, setListError] = useState("")
  const [loadingList, setLoadingList] = useState(true)
  const [activeId, setActiveId] = useState<string | null>(null)

  const [messages, setMessages] = useState<Message[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState("")

  const [dmOpen, setDmOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<{ id: string; name: string; organization: string | null }[]>([])
  const [searching, setSearching] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const activeRef = useRef<string | null>(null)
  activeRef.current = activeId
  const messagesRef = useRef<Message[]>([])
  messagesRef.current = messages
  const pollBusy = useRef(false)

  const active = useMemo(() => [...channels, ...dms].find((c) => c.id === activeId) ?? null, [channels, dms, activeId])

  const loadList = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/channels", { cache: "no-store" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to load chats")
      setChannels(data.data.channels)
      setDms(data.data.dms)
      setListError("")
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Failed to load chats")
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    loadList()
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") loadList()
    }, LIST_POLL_MS)
    return () => window.clearInterval(t)
  }, [loadList])

  // Open #general by default on wide screens once the list arrives
  useEffect(() => {
    if (activeId || channels.length === 0) return
    if (window.matchMedia("(min-width: 768px)").matches) {
      setActiveId((channels.find((c) => c.name === "general") ?? channels[0]).id)
    }
  }, [channels, activeId])

  // Load the latest page when switching chats
  useEffect(() => {
    if (!activeId) return
    let cancelled = false
    setMessages([])
    setHasMore(false)
    setSendError("")
    setLoadingMessages(true)
    stickToBottom.current = true
    fetch(`/api/chat/channels/${activeId}/messages`, { cache: "no-store" })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled || !ok) return
        setMessages(d.data.messages)
        setHasMore(d.data.hasMore)
        // Opening a chat reads it
        setChannels((prev) => prev.map((c) => (c.id === activeId ? { ...c, unread: 0 } : c)))
        setDms((prev) => prev.map((c) => (c.id === activeId ? { ...c, unread: 0 } : c)))
      })
      .finally(() => !cancelled && setLoadingMessages(false))
    return () => {
      cancelled = true
    }
  }, [activeId])

  // Poll for new messages in the open chat
  useEffect(() => {
    if (!activeId) return
    const t = window.setInterval(async () => {
      if (document.visibilityState !== "visible" || activeRef.current !== activeId || pollBusy.current) return
      const current = messagesRef.current
      const last = current[current.length - 1]?.createdAt
      const url = `/api/chat/channels/${activeId}/messages${last ? `?after=${encodeURIComponent(last)}` : ""}`
      pollBusy.current = true
      try {
        const r = await fetch(url, { cache: "no-store" })
        const d = r.ok ? await r.json() : null
        if (d?.data && activeRef.current === activeId) {
          setMessages((prev) => (last ? mergeMessages(prev, d.data.messages) : d.data.messages))
        }
      } catch {
        // transient network error: try again next tick
      } finally {
        pollBusy.current = false
      }
    }, MESSAGE_POLL_MS)
    return () => window.clearInterval(t)
  }, [activeId])

  // Keep the view pinned to the newest message unless the reader scrolled up
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
  }, [messages])

  const onScroll = () => {
    const el = scrollRef.current
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const loadOlder = async () => {
    if (!activeId || messages.length === 0) return
    const el = scrollRef.current
    const prevHeight = el?.scrollHeight ?? 0
    stickToBottom.current = false
    const res = await fetch(`/api/chat/channels/${activeId}/messages?before=${encodeURIComponent(messages[0].createdAt)}`)
    const d = await res.json().catch(() => null)
    if (!res.ok || !d?.data) return
    setMessages((prev) => mergeMessages(d.data.messages, prev))
    setHasMore(d.data.hasMore)
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - prevHeight
    })
  }

  const send = async () => {
    const body = draft.trim()
    if (!activeId || !body || sending) return
    setSending(true)
    setSendError("")
    try {
      const res = await fetch(`/api/chat/channels/${activeId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || "Failed to send")
      stickToBottom.current = true
      setMessages((prev) => mergeMessages(prev, [d.data]))
      setDraft("")
    } catch (e) {
      setSendError(e instanceof Error ? e.message : "Failed to send")
    } finally {
      setSending(false)
    }
  }

  const removeMessage = async (m: Message) => {
    if (!confirm("Delete this message?")) return
    const res = await fetch(`/api/chat/messages/${m.id}`, { method: "DELETE" })
    if (res.ok) setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, body: null, deleted: true } : x)))
  }

  // Member search for a new DM (debounced)
  useEffect(() => {
    if (!dmOpen) return
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    setSearching(true)
    const t = window.setTimeout(() => {
      fetch(`/api/chat/directory?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((d) => setResults(d.data ?? []))
        .catch(() => setResults([]))
        .finally(() => setSearching(false))
    }, 300)
    return () => window.clearTimeout(t)
  }, [query, dmOpen])

  const openDm = async (memberId: string) => {
    const res = await fetch("/api/chat/dm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) {
      alert(d.error || "Could not open the conversation")
      return
    }
    setDmOpen(false)
    setQuery("")
    await loadList()
    setActiveId(d.data.id)
  }

  if (loadingList) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Loading chat...</p>
  }

  if (listError) {
    return (
      <div className="mx-auto max-w-md space-y-3 py-12 text-center">
        <p className="text-sm text-muted-foreground">{listError}</p>
        <Link href="/member/membership">
          <Button variant="outline">Go to membership</Button>
        </Link>
      </div>
    )
  }

  const listItem = (c: ChatItem) => (
    <button
      key={c.id}
      type="button"
      onClick={() => setActiveId(c.id)}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
        c.id === activeId ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted",
        c.unread > 0 && c.id !== activeId && "font-semibold text-foreground",
      )}
    >
      {c.kind === "channel" ? (
        <Hash className="h-4 w-4 shrink-0 text-muted-foreground" />
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">
          {initials(c.name)}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{c.name}</span>
      {c.unread > 0 && c.id !== activeId && (
        <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
          {c.unread > 99 ? "99+" : c.unread}
        </span>
      )}
    </button>
  )

  return (
    <div className="flex h-[calc(100dvh-5rem)] min-h-[480px] overflow-hidden rounded-xl border bg-card lg:h-[calc(100dvh-3rem)]">
      {/* Chat list */}
      <aside className={cn("w-full shrink-0 flex-col border-r md:flex md:w-64", activeId ? "hidden" : "flex")}>
        <div className="flex items-center justify-between border-b p-3 pl-14 md:pl-3">
          <h1 className="text-base font-semibold">Chat</h1>
          <Button size="sm" variant="ghost" onClick={() => setDmOpen(true)} title="New direct message">
            <MessageSquarePlus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-2">
          <div>
            <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Channels</p>
            {channels.length === 0 ? (
              <p className="px-2 text-xs text-muted-foreground">No channels yet.</p>
            ) : (
              channels.map(listItem)
            )}
          </div>
          <div>
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-xs font-medium text-muted-foreground">Direct messages</p>
            </div>
            {dms.length === 0 ? (
              <button type="button" onClick={() => setDmOpen(true)} className="px-2 text-xs text-primary hover:underline">
                Message a member
              </button>
            ) : (
              dms.map(listItem)
            )}
          </div>
        </div>
      </aside>

      {/* Conversation */}
      <section className={cn("min-w-0 flex-1 flex-col", activeId ? "flex" : "hidden md:flex")}>
        {!active ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            Choose a channel or start a direct message.
          </div>
        ) : (
          <>
            <header className="flex items-center gap-2 border-b p-3 pl-14 md:pl-3">
              <Button size="icon" variant="ghost" className="md:hidden" onClick={() => setActiveId(null)} aria-label="Back to chats">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate font-semibold">
                  {active.kind === "channel" && <Hash className="h-4 w-4 text-muted-foreground" />}
                  {active.name}
                </p>
                {active.kind === "channel" && (
                  <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                    <Users className="h-3 w-3" /> {active.memberCount}
                    {active.description ? ` · ${active.description}` : ""}
                  </p>
                )}
              </div>
            </header>

            <div ref={scrollRef} onScroll={onScroll} className="flex-1 space-y-3 overflow-y-auto p-4">
              {hasMore && (
                <div className="text-center">
                  <Button size="sm" variant="ghost" onClick={loadOlder}>
                    Load older messages
                  </Button>
                </div>
              )}
              {loadingMessages ? (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading messages...
                </p>
              ) : messages.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No messages yet. Say hello!</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={cn("group flex gap-2", m.mine && "flex-row-reverse")}>
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        m.isTeam ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                      )}
                    >
                      {initials(m.authorName)}
                    </span>
                    <div className={cn("max-w-[80%] space-y-0.5", m.mine && "items-end text-right")}>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{m.mine ? "You" : m.authorName}</span> ·{" "}
                        {timeLabel(m.createdAt)}
                      </p>
                      <div className={cn("flex items-center gap-1", m.mine && "flex-row-reverse")}>
                        <p
                          className={cn(
                            "whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-left text-sm",
                            m.deleted
                              ? "italic text-muted-foreground"
                              : m.mine
                                ? "bg-primary text-primary-foreground"
                                : m.isTeam
                                  ? "border border-primary/30 bg-primary/5"
                                  : "bg-muted",
                          )}
                        >
                          {m.deleted ? "This message was deleted" : m.body}
                        </p>
                        {m.mine && !m.deleted && (
                          <button
                            type="button"
                            onClick={() => removeMessage(m)}
                            className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                            aria-label="Delete message"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              className="border-t p-3"
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
            >
              <div className="flex items-end gap-2">
                <Textarea
                  rows={1}
                  value={draft}
                  maxLength={MAX_LENGTH}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      send()
                    }
                  }}
                  placeholder={active.kind === "channel" ? `Message #${active.name}` : `Message ${active.name}`}
                  className="max-h-40 min-h-[40px] resize-none"
                />
                <Button type="submit" size="icon" disabled={!draft.trim() || sending} aria-label="Send">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {sendError ? <span className="text-red-600">{sendError}</span> : "Enter to send · Shift+Enter for a new line"}
              </p>
            </form>
          </>
        )}
      </section>

      {/* New DM */}
      <Dialog open={dmOpen} onOpenChange={setDmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New direct message</DialogTitle>
            <DialogDescription>Search active FOSStar members by name.</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name" className="pl-9" />
          </div>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {searching ? (
              <li className="py-4 text-center text-sm text-muted-foreground">Searching...</li>
            ) : query.trim().length >= 2 && results.length === 0 ? (
              <li className="py-4 text-center text-sm text-muted-foreground">No members found.</li>
            ) : (
              results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => openDm(r.id)}
                    className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-muted"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                      {initials(r.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{r.name}</span>
                      {r.organization && <span className="block truncate text-xs text-muted-foreground">{r.organization}</span>}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  )
}
