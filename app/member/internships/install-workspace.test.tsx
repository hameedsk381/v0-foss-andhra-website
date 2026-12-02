import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { InstallWorkspace } from "./install-workspace"

beforeEach(() => vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false })))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("prompts the browser to install the internship workspace and hides the control after acceptance", async () => {
  render(<InstallWorkspace />)
  const prompt = vi.fn().mockResolvedValue(undefined)
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: "accepted" }),
  })
  act(() => { window.dispatchEvent(event) })
  expect(event.defaultPrevented).toBe(true)
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Install workspace" })) })
  expect(prompt).toHaveBeenCalledOnce()
  expect(screen.queryByRole("button", { name: "Install workspace" })).toBeNull()
})

it("shows browser instructions when native install prompting is unavailable", () => {
  render(<InstallWorkspace />)
  fireEvent.click(screen.getByRole("button", { name: "Install workspace" }))
  expect(screen.getByRole("status")).toHaveTextContent("In Chrome or Edge")
})
