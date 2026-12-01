import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import AdminChatPage from "./page"
import { AdminPermissions } from "@/components/admin/permissions"

const channels = [
  { id: "general", name: "general", slug: "general", isPublic: true, archived: false },
  { id: "projects", name: "projects", slug: "projects", isPublic: false, archived: false },
  { id: "past", name: "past", slug: "past", isPublic: false, archived: true },
].map((channel) => ({ ...channel, _count: { ChatMember: 0, ChatMessage: 1 } }))

const response = (data: unknown) => new Response(JSON.stringify({ success: true, data }))

function history(channel: string) {
  return response({ messages: [{ id: channel, authorName: "Member", body: `Message in ${channel}`, createdAt: "2026-12-01T12:00:00.000Z" }] })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("admin chat", () => {
  it("keeps the selected channel when a previous request resolves late", async () => {
    let resolveGeneral: (value: Response) => void = () => {}
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.endsWith("/channels")) return Promise.resolve(response(channels))
      if (url.endsWith("/members")) return Promise.resolve(response([]))
      if (url.includes("/general/")) return new Promise<Response>((resolve) => { resolveGeneral = resolve })
      return Promise.resolve(history("projects"))
    }))
    render(<AdminPermissions role="admin"><AdminChatPage /></AdminPermissions>)

    fireEvent.click(await screen.findByRole("button", { name: /projects/i }))
    await screen.findByText("Message in projects")
    await act(async () => { resolveGeneral(history("general")) })
    expect(screen.queryByText("Message in general")).toBeNull()
    expect(screen.getByRole("textbox", { name: "Post as FOSS Andhra Team" })).toHaveAttribute("placeholder", "Write a message for #projects")
  })

  it("finds archived channels and confirms removal before sending a request", async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") return Promise.resolve(response({}))
      if (url.endsWith("/channels")) return Promise.resolve(response(channels))
      if (url.endsWith("/members")) return Promise.resolve(response([]))
      return Promise.resolve(history(url.includes("/past/") ? "past" : "general"))
    })
    vi.stubGlobal("fetch", fetchMock)
    render(<AdminPermissions role="editor"><AdminChatPage /></AdminPermissions>)

    await screen.findByText("Message in general")
    fireEvent.change(screen.getByRole("combobox", { name: "Channel status" }), { target: { value: "archived" } })
    fireEvent.click(screen.getByRole("button", { name: /past/i }))
    await screen.findByText("Message in past")
    fireEvent.click(screen.getByRole("button", { name: "Remove message by Member" }))

    const dialog = within(await screen.findByRole("dialog"))
    expect(dialog.getByText("Remove message?")).toBeVisible()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false)
    await act(async () => { fireEvent.click(dialog.getByRole("button", { name: "Confirm" })) })
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/chat/messages/past", expect.objectContaining({ method: "DELETE" }))
  })

  it("shows channel history and roster to viewers without moderation controls", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.endsWith("/channels")) return Promise.resolve(response(channels))
      if (url.endsWith("/members")) return Promise.resolve(response([]))
      return Promise.resolve(history("general"))
    }))
    render(<AdminPermissions role="viewer"><AdminChatPage /></AdminPermissions>)
    await screen.findByText("Message in general")
    expect(screen.getByRole("tab", { name: "Members" })).toBeVisible()
    expect(screen.queryByRole("tab", { name: "Settings" })).toBeNull()
    expect(screen.queryByRole("button", { name: "New channel" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Remove message by Member" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Post to channel" })).toBeNull()
  })
})

