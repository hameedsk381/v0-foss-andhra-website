import { act, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { InternshipChecklist } from "./checklist"

const { update } = vi.hoisted(() => ({ update: vi.fn() }))
vi.mock("./actions", () => ({ updateOnboardingTask: update }))

it("saves the selected onboarding task and reports a failed save", async () => {
  update.mockRejectedValueOnce(new Error("Unavailable"))
  render(<InternshipChecklist id="internship" progress={{ reviewedOffer: false, reviewedDates: true, reviewedOffice: false }} />)
  await act(async () => { screen.getByRole("button", { name: "Read your offer letter" }).click() })
  const sent = update.mock.calls[0][0] as FormData
  expect(Object.fromEntries(sent)).toEqual({ id: "internship", task: "reviewedOffer", done: "true" })
  expect(screen.getByRole("alert")).toHaveTextContent("Could not save your progress")
  expect(screen.getByText("1 of 3 complete")).toBeVisible()
})
