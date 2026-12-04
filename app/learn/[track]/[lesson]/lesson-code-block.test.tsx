import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { LessonCodeBlock } from "./lesson-code-block"

afterEach(() => vi.unstubAllGlobals())

it("labels shell examples and copies commands without modifying them", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", { clipboard: { writeText } })
  const code = "cd \"$HOME/foss-linux-lab\"\nprintf 'notes\\n'"
  render(<LessonCodeBlock code={code} language="sh" />)

  expect(screen.getByLabelText("Terminal commands").textContent).toBe(code)
  fireEvent.click(screen.getByRole("button", { name: "Copy commands" }))
  await screen.findByRole("button", { name: "Copied" })
  expect(writeText).toHaveBeenCalledWith(code)
})

it("offers manual copying when clipboard access fails", async () => {
  vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } })
  render(<LessonCodeBlock code="const total = 2" language="js" />)

  fireEvent.click(screen.getByRole("button", { name: "Copy code" }))
  expect(await screen.findByText("Couldn’t copy. Select the text to copy it manually.")).toBeTruthy()
})
