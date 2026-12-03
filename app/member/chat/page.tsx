"use client"

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ChevronDown, Hash, Loader2, Lock, MessageSquarePlus, Search, Send, Trash2, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface ChatItem {
  id: string
  kind: "channel" | "dm"
  canModerate?: boolean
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

/** Merge by message ID and match the server cursor order. */
function mergeMessages(prev: Message[], incoming: Message[]) {
  if (incoming.length === 0) return prev
  const byId = new Map(prev.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : Number(a.id > b.id)))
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
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pendingSends, setPendingSends] = useState<Record<string, boolean>>({})
  const [historyError, setHistoryError] = useState("")
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState("")
  const [reload, setReload] = useState(0)
  const [conversationQuery, setConversationQuery] = useState("")
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [collapsed, setCollapsed] = useState({ channels: false, dms: false })
  const [dmError, setDmError] = useState("")
  const [openingDm, setOpeningDm] = useState(false)
  const [messageSearchOpen, setMessageSearchOpen] = useState(false)
  const [messageQuery, setMessageQuery] = useState("")
  const [messageResults, setMessageResults] = useState<Message[]>([])
  const [searchingMessages, setSearchingMessages] = useState(false)
  const [messageSearchError, setMessageSearchError] = useState("")
  const [moreMatches, setMoreMatches] = useState(false)
  const [sendError, setSendError] = useState("")

  const [dmOpen, setDmOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<{ id: string; name: string; organization: string | null }[]>([])
  const [searching, setSearching] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const activeRef = useRef<string | null>(null)
  const viewRef = useRef(0)
  const deletionsRef = useRef(new Set<string>())
  const draft = activeId ? drafts[activeId] ?? "" : ""
  const sending = !!(activeId && pendingSends[activeId])

  const selectChat = useCallback((id: string | null) => {
    if (activeRef.current === id) return
    activeRef.current = id
    viewRef.current++
    deletionsRef.current = new Set()
    setMessages([])
    setHasMore(false)
    setLoadingMessages(!!id)
    setLoadingOlder(false)
    setOlderError("")
    setHistoryError("")
    setSendError("")
    setMessageQuery("")
    setMessageResults([])
    setMessageSearchError("")
    setMessageSearchOpen(false)
    setActiveId(id)
  }, [])

  const active = useMemo(() => [...channels, ...dms].find((c) => c.id === activeId) ?? null, [channels, dms, activeId])

  useEffect(() => {
    if (activeId && !active && !loadingList && !listError) selectChat(null)
  }, [activeId, active, loadingList, listError, selectChat])

  const loadList = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/channels", { cache: "no-store" })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setChannels([])
          setDms([])
          selectChat(null)
        }
        throw new Error(data.error || "Failed to load chats")
      }
      setChannels(data.data.channels)
      setDms(data.data.dms)
      setListError("")
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Failed to load chats")
    } finally {
      setLoadingList(false)
    }
  }, [selectChat])

  useEffect(() => {
    loadList()
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") loadList()
    }, LIST_POLL_MS)
    return () => window.clearInterval(t)
  }, [loadList])

  const openedFromLink = useRef(false)
  useEffect(() => {
    if (activeId || channels.length === 0) return
    if (!openedFromLink.current) {
      openedFromLink.current = true
      const requested = new URLSearchParams(window.location.search).get("channel")
      if (requested && channels.some(({ id }) => id === requested)) {
        selectChat(requested)
        return
      }
    }
    // Open #general by default on wide screens.
    if (window.matchMedia("(min-width: 768px)").matches) {
      selectChat((channels.find((c) => c.name === "general") ?? channels[0]).id)
    }
  }, [channels, activeId, selectChat])

  // Load the latest page and maintain one sequential sync loop for this conversation.
  useEffect(() => {
    if (!activeId) return
    const controller = new AbortController()
    const view = viewRef.current
    let cursor = ""
    let syncAt = ""
    let initialized = false
    let busy = false
    stickToBottom.current = true
    setLoadingMessages(true)
    setHistoryError("")

    async function sync() {
      if (busy || controller.signal.aborted || viewRef.current !== view) return
      busy = true
      try {
        const params = new URLSearchParams()
        if (cursor) params.set("after", cursor)
        if (syncAt) params.set("deletedSince", syncAt)
        const res = await fetch(`/api/chat/channels/${activeId}/messages?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        const d = await res.json()
        if (controller.signal.aborted || viewRef.current !== view) return
        if (!res.ok) {
          if ([400, 401, 403, 404].includes(res.status)) {
            setMessages([])
            setMessageResults([])
            setMessageQuery("")
            setMessageSearchOpen(false)
            setHasMore(false)
            cursor = ""
            syncAt = ""
            initialized = false
          }
          throw new Error(d.error || "Could not load messages")
        }

        const incoming: Message[] = d.data.messages
        const deleted = deletionsRef.current
        for (const id of d.data.deletedIds as string[]) deleted.add(id)
        if (d.data.deletedIds.length) setMessageResults((prev) => prev.filter((m) => !deleted.has(m.id)))
        setMessages((prev) => {
          const merged = mergeMessages(prev, incoming)
          return merged.map((m) => deleted.has(m.id) && !m.deleted ? { ...m, body: null, deleted: true } : m)
        })
        if (!cursor) setHasMore(d.data.hasMore)
        cursor = incoming.at(-1)?.id ?? cursor
        syncAt = new Date(Date.parse(d.data.syncAt) - 1000).toISOString()
        initialized = true
        setHistoryError("")
      } catch (error) {
        if (!controller.signal.aborted && viewRef.current === view) {
          setHistoryError(error instanceof Error ? error.message : "Could not load messages")
        }
      } finally {
        busy = false
        if (!controller.signal.aborted && viewRef.current === view) setLoadingMessages(false)
      }
    }

    void sync()
    const timer = window.setInterval(() => {
      if (initialized && document.visibilityState === "visible") void sync()
    }, MESSAGE_POLL_MS)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [activeId, reload])

  useEffect(() => {
    const query = messageQuery.trim()
    if (!activeId || !messageSearchOpen || !query) return
    const controller = new AbortController()
    const view = viewRef.current
    setSearchingMessages(true)
    setMessageResults([])
    setMoreMatches(false)
    setMessageSearchError("")

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/chat/channels/${activeId}/messages?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
          cache: "no-store",
        })
        const data = await res.json()
        if (controller.signal.aborted || viewRef.current !== view) return
        if (!res.ok) throw new Error(data.error || "Could not search messages")
        setMessageResults(data.data.messages)
        setMoreMatches(data.data.hasMore)
      } catch (error) {
        if (!controller.signal.aborted && viewRef.current === view) {
          setMessageSearchError(error instanceof Error ? error.message : "Could not search messages")
        }
      } finally {
        if (!controller.signal.aborted && viewRef.current === view) setSearchingMessages(false)
      }
    }, 300)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [activeId, messageQuery, messageSearchOpen])

  // Keep the view pinned to the newest message unless the reader scrolled up
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
  }, [messages, messageSearchOpen])

  const onScroll = () => {
    const el = scrollRef.current
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const loadOlder = async () => {
    if (!activeId || messages.length === 0 || loadingOlder) return
    const view = viewRef.current
    const el = scrollRef.current
    const prevHeight = el?.scrollHeight ?? 0
    stickToBottom.current = false
    setLoadingOlder(true)
    setOlderError("")
    try {
      const res = await fetch(`/api/chat/channels/${activeId}/messages?before=${encodeURIComponent(messages[0].id)}`)
      const d = await res.json()
      if (viewRef.current !== view) return
      if (!res.ok) throw new Error(d.error || "Could not load older messages")
      const deleted = deletionsRef.current
      const older = (d.data.messages as Message[]).map((m) =>
        deleted.has(m.id) ? { ...m, body: null, deleted: true } : m,
      )
      setMessages((prev) => mergeMessages(older, prev))
      setHasMore(d.data.hasMore)
      requestAnimationFrame(() => {
        if (el && viewRef.current === view) el.scrollTop += el.scrollHeight - prevHeight
      })
    } catch (error) {
      if (viewRef.current === view) setOlderError(error instanceof Error ? error.message : "Could not load older messages")
    } finally {
      if (viewRef.current === view) setLoadingOlder(false)
    }
  }

  const send = async () => {
    const body = draft.trim()
    if (!activeId || !body || sending || loadingMessages || historyError || (messageSearchOpen && messageQuery.trim())) return
    const view = viewRef.current
    setPendingSends((prev) => ({ ...prev, [activeId]: true }))
    setSendError("")
    try {
      const res = await fetch(`/api/chat/channels/${activeId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || "Failed to send")
      if (viewRef.current === view) {
        stickToBottom.current = true
        setMessages((prev) => mergeMessages(prev, [d.data]))
      }
      setDrafts((prev) => prev[activeId] === draft ? { ...prev, [activeId]: "" } : prev)
    } catch (error) {
      if (viewRef.current === view) setSendError(error instanceof Error ? error.message : "Failed to send")
    } finally {
      setPendingSends((prev) => ({ ...prev, [activeId]: false }))
    }
  }

  const removeMessage = async (m: Message) => {
    if (!confirm("Delete this message?")) return
    const view = viewRef.current
    try {
      const res = await fetch(`/api/chat/messages/${m.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Could not delete message")
      if (viewRef.current !== view) return
      deletionsRef.current.add(m.id)
      setMessageResults((prev) => prev.filter((x) => x.id !== m.id))
      setMessages((prev) => prev.map((x) => x.id === m.id ? { ...x, body: null, deleted: true } : x))
    } catch {
      if (viewRef.current === view) setSendError("Could not delete message")
    }
  }

  // Member search for a new DM (debounced)
  useEffect(() => {
    if (!dmOpen) return
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setSearching(false)
      return
    }
    const controller = new AbortController()
    setResults([])
    setSearching(true)
    const t = window.setTimeout(() => {
      fetch(`/api/chat/directory?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => { if (!controller.signal.aborted) setResults(d.data ?? []) })
        .catch(() => { if (!controller.signal.aborted) setResults([]) })
        .finally(() => { if (!controller.signal.aborted) setSearching(false) })
    }, 300)
    return () => {
      controller.abort()
      window.clearTimeout(t)
    }
  }, [query, dmOpen])

  const openDm = async (memberId: string) => {
    if (openingDm) return
    setOpeningDm(true)
    setDmError("")
    try {
      const res = await fetch("/api/chat/dm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || "Could not open the conversation")
      await loadList()
      selectChat(d.data.id)
      setDmOpen(false)
      setQuery("")
    } catch (error) {
      setDmError(error instanceof Error ? error.message : "Could not open the conversation")
    } finally {
      setOpeningDm(false)
    }
  }

  if (loadingList) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Loading chat...</p>
  }

  if (listError && !channels.length && !dms.length) {
    return (
      <div className="mx-auto max-w-md space-y-3 py-12 text-center">
        <p className="text-sm text-muted-foreground">{listError}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={() => void loadList()}>Retry</Button>
          <Button variant="ghost" asChild><Link href="/member/membership">Go to membership</Link></Button>
        </div>
      </div>
    )
  }

  const matchesConversation = (item: ChatItem) =>
    item.name.toLowerCase().includes(conversationQuery.trim().toLowerCase()) && (!unreadOnly || item.unread > 0)
  const visibleChannels = channels.filter(matchesConversation)
  const visibleDms = dms.filter(matchesConversation)
  const searchTerm = messageSearchOpen && messageQuery.trim()
  const visibleMessages = searchTerm ? messageResults.filter((m) => !deletionsRef.current.has(m.id)) : messages

  const listItem = (c: ChatItem) => (
    <button
      key={c.id}
      type="button"
      onClick={() => selectChat(c.id)}
      aria-current={c.id === activeId ? "true" : undefined}
      className={cn(
        "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors",
        c.id === activeId ? "bg-primary/10 font-semibold text-primary" : "text-foreground hover:bg-muted",
        c.unread > 0 && c.id !== activeId && "font-semibold",
      )}
    >
      {c.kind === "channel" ? (
        c.isPublic ? <Hash className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0" />
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
          {initials(c.name)}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{c.name}</span>
      {c.unread > 0 && c.id !== activeId && (
        <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
          {c.unread > 99 ? "99+" : c.unread}
        </span>
      )}
    </button>
  )

  return (
    <div className="flex h-[calc(100dvh-5rem)] min-h-0 overflow-hidden rounded-xl border bg-card lg:h-[calc(100dvh-3rem)]">
      {/* Conversation navigation */}
      <aside aria-label="Conversations" className={cn("w-full shrink-0 flex-col bg-background text-foreground md:flex md:w-72 md:border-r", activeId ? "hidden" : "flex")}>
        <div className="flex min-h-16 items-center justify-between gap-2 border-b border-border px-4">
          <h1 className="text-lg font-semibold">Member chat</h1>
          <Button size="icon" variant="ghost" className="h-11 w-11 hover:bg-muted hover:text-foreground" onClick={() => setDmOpen(true)} aria-label="New direct message">
            <MessageSquarePlus className="h-5 w-5" />
          </Button>
        </div>
        <div className="space-y-2 border-b border-border p-3">
          <div className="relative">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Find a conversation" placeholder="Find a conversation" value={conversationQuery}
              onChange={(event) => setConversationQuery(event.target.value)} className="h-11 border-input bg-card pl-9 text-foreground placeholder:text-muted-foreground" />
          </div>
          <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(!unreadOnly)}
            className={cn("min-h-11 rounded-lg px-3 text-sm font-medium hover:bg-muted", unreadOnly && "bg-primary/10 text-primary")}>
            Unread only
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {([
            { key: "channels", label: "Channels", items: visibleChannels, empty: "No channels yet." },
            { key: "dms", label: "Direct messages", items: visibleDms, empty: "No direct messages yet." },
          ] as const).map(({ key, label, items, empty }) => (
            <div key={key}>
              <button type="button" aria-expanded={!collapsed[key]} aria-controls={`chat-list-${key}`}
                onClick={() => setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }))}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-muted-foreground hover:bg-muted">
                <ChevronDown className={cn("h-4 w-4", collapsed[key] && "-rotate-90")} />
                {label}
              </button>
              <div id={`chat-list-${key}`} hidden={collapsed[key]}>
                {items.length ? items.map(listItem) : (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    {unreadOnly || conversationQuery.trim() ? "No matching conversations." : empty}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Conversation */}
      <section aria-label={active ? active.name : "Conversation"} className={cn("min-w-0 flex-1 flex-col", activeId ? "flex" : "hidden md:flex")}>
        {!active ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            Choose a channel or start a direct message.
          </div>
        ) : (
          <>
            <header className="flex min-h-16 shrink-0 items-center gap-2 border-b px-3 md:px-5">
              <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0 md:hidden" onClick={() => selectChat(null)} aria-label="Back to chats">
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
                {active.canModerate && <p className="text-xs font-medium text-primary">Channel moderator</p>}
              </div>
              <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0" aria-label="Search messages" aria-pressed={messageSearchOpen} onClick={() => {
                setMessageSearchOpen(!messageSearchOpen)
                if (messageSearchOpen) setMessageQuery("")
              }}><Search className="h-4 w-4" /></Button>
            </header>
            {listError && <p role="status" className="border-b px-4 py-2 text-sm text-muted-foreground">{listError}</p>}
            {messageSearchOpen && (
              <div className="border-b px-4 py-2">
                <Input autoFocus aria-label="Search messages" placeholder="Search this conversation" value={messageQuery} onChange={(event) => setMessageQuery(event.target.value)} />
                {!!searchTerm && moreMatches && <p className="mt-2 text-xs text-muted-foreground">Showing the 50 most recent matches. Refine your search to narrow the results.</p>}
              </div>
            )}
            {historyError && (
              <div role="alert" className="flex items-center justify-between gap-2 border-b px-4 py-2 text-sm">
                <span>{historyError}</span>
                <Button size="sm" variant="outline" onClick={() => setReload((n) => n + 1)}>Retry</Button>
              </div>
            )}

            <div ref={scrollRef} onScroll={onScroll} aria-label="Messages" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 md:p-5">
              {hasMore && !searchTerm && (
                <div className="text-center">
                  <Button size="sm" variant="ghost" onClick={loadOlder} disabled={loadingOlder || loadingMessages}>
                    {loadingOlder ? "Loading older messages…" : olderError ? "Retry loading older messages" : "Load older messages"}
                  </Button>
                  {olderError && <p role="alert" className="mt-1 text-xs text-destructive">{olderError}</p>}
                </div>
              )}
              {searchTerm && messageSearchError ? (
                <p role="alert" className="py-8 text-center text-sm text-destructive">{messageSearchError}</p>
              ) : loadingMessages || (searchTerm && searchingMessages) ? (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> {searchTerm ? "Searching messages…" : "Loading messages…"}
                </p>
              ) : visibleMessages.length === 0 ? (
                !historyError && <p className="py-8 text-center text-sm text-muted-foreground">{searchTerm ? "No matching messages." : "No messages yet. Say hello!"}</p>
              ) : (
                visibleMessages.map((m, index) => (
                  <Fragment key={m.id}>
                  {(index === 0 || new Date(visibleMessages[index - 1].createdAt).toDateString() !== new Date(m.createdAt).toDateString()) && (
                    <div className="flex items-center gap-3 py-2 text-xs font-medium text-muted-foreground">
                      <span aria-hidden="true" className="h-px flex-1 bg-border" />
                      <time dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</time>
                      <span aria-hidden="true" className="h-px flex-1 bg-border" />
                    </div>
                  )}
                  <div className="group flex items-start gap-3">
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold",
                        m.isTeam ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                      )}
                    >
                      {initials(m.authorName)}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{m.mine ? "You" : m.authorName}</span> ·{" "}
                        {timeLabel(m.createdAt)}
                      </p>
                      <div className="flex items-start gap-2">
                        <p
                          className={cn(
                            "min-w-0 whitespace-pre-wrap break-words text-sm",
                            m.deleted && "text-muted-foreground",
                          )}
                        >
                          {m.deleted ? "This message was deleted" : m.body}
                        </p>
                        {(m.mine || active.canModerate) && !m.deleted && (
                          <button
                            type="button"
                            onClick={() => removeMessage(m)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive md:opacity-0 md:focus:opacity-100 md:group-hover:opacity-100"
                            aria-label="Delete message"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  </Fragment>
                ))
              )}
            </div>

            <form hidden={!!searchTerm}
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
                  aria-label="Message"
                  onChange={(e) => {
                    const value = e.target.value
                    if (activeId) setDrafts((prev) => ({ ...prev, [activeId]: value }))
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      send()
                    }
                  }}
                  placeholder={active.kind === "channel" ? `Message #${active.name}` : `Message ${active.name}`}
                  className="max-h-40 min-h-11 resize-none"
                />
                <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!draft.trim() || sending || loadingMessages || !!historyError} aria-label="Send message">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <p aria-live="polite" className="mt-1 text-xs text-muted-foreground">
                {sendError ? <span className="text-destructive">{sendError}</span> : "Enter to send · Shift+Enter for a new line"}
              </p>
            </form>
          </>
        )}
      </section>

      {/* New DM */}
      <Dialog open={dmOpen} onOpenChange={(open) => { setDmOpen(open); if (!open) setDmError("") }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New direct message</DialogTitle>
            <DialogDescription>Search active FOSStar members by name.</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus aria-label="Member name" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name" className="pl-9" />
          </div>
          {dmError && <p role="alert" className="text-sm text-destructive">{dmError}</p>}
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
                    disabled={openingDm}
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
