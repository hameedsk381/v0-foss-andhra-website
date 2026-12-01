import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import MemberChatPage from "./page"

const channels = ["general", "projects"].map((name) => ({
  id: name, kind: "channel", name, isPublic: true, memberCount: 2, unread: 0,
}))

const response = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status })

function message(id: string, body: string) {
  return { id, body, authorName: "Member", mine: false, createdAt: "2026-12-01T12:00:00.000Z" }
}

function history(id: string) {
  return response({
    messages: [message(id, `Welcome to ${id}`)],
    hasMore: false,
    deletedIds: [],
    syncAt: "2026-12-01T12:00:00.000Z",
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("member chat", () => {
  it("keeps drafts and late send responses in their original conversation", async () => {
    let finishSend: (value: Response) => void = () => {}
    vi.stubGlobal("fetch", vi.fn((url: string, options?: RequestInit) => {
      if (url === "/api/chat/channels") return Promise.resolve(response({ channels, dms: [] }))
      if (options?.method === "POST") return new Promise<Response>((resolve) => { finishSend = resolve })
      return Promise.resolve(history(url.includes("/projects/") ? "projects" : "general"))
    }))
    render(<MemberChatPage />)

    fireEvent.click(await screen.findByRole("button", { name: "general" }))
    await screen.findByText("Welcome to general")
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "General draft" } })
    fireEvent.click(screen.getByRole("button", { name: "Send message" }))
    fireEvent.click(screen.getByRole("button", { name: "projects" }))
    await screen.findByText("Welcome to projects")
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("")
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "Projects draft" } })

    await act(async () => finishSend(response(message("sent", "General draft"), 201)))
    expect(screen.queryByText("General draft")).toBeNull()
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Projects draft")
    fireEvent.click(screen.getByRole("button", { name: "general" }))
    await screen.findByText("Welcome to general")
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "projects" })) })
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Projects draft")
  })

  it("shows a retry action when history fails to load", async () => {
    let attempts = 0
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/chat/channels") return Promise.resolve(response({ channels, dms: [] }))
      attempts++
      return Promise.resolve(attempts === 1 ? new Response(JSON.stringify({ error: "History unavailable" }), { status: 500 }) : history("general"))
    }))
    render(<MemberChatPage />)
    fireEvent.click(await screen.findByRole("button", { name: "general" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("History unavailable")
    expect(screen.queryByText("No messages yet. Say hello!")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    await screen.findByText("Welcome to general")
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  })
})

