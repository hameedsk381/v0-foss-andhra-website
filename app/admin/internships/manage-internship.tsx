"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { InternshipCheckIns, type CheckInSummary } from "@/app/member/internships/check-ins"
import { InternshipActivityLog, type ActivityEntry } from "@/app/member/internships/activity-log"

const selectStyle = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm"

export function ManageInternship({
  id, name, department, mentorId, mentors, departments, transfers, checkIns, activities, weekStart, canEdit, canTransfer, canComplete, readyToComplete,
}: {
  id: string
  name: string
  department: string | null
  mentorId: string | null
  mentors: { id: string; name: string; headline: string }[]
  departments: string[]
  transfers: { id: string; fromDepartment: string | null; toDepartment: string; date: string }[]
  checkIns: CheckInSummary[]
  activities: ActivityEntry[]
  weekStart: string
  canEdit: boolean
  canTransfer: boolean
  canComplete: boolean
  readyToComplete: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [destination, setDestination] = useState("")
  const [mentor, setMentor] = useState("")
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const [confirmCompletion, setConfirmCompletion] = useState(false)
  const choices = departments.filter((item) => item.toLowerCase() !== department?.toLowerCase())

  async function save(data: { action: "mentor"; mentorId: string | null } | { action: "transfer"; department: string } | { action: "complete" }) {
    setBusy(data.action)
    setError("")
    try {
      const response = await fetch(`/api/admin/internships/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error || "Could not save the change")
      }
      setOpen(false)
      toast({ title: data.action === "complete" ? "Internship completed and certificate issued" : data.action === "transfer" ? "Intern transferred" : "Mentor updated" })
      router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the change")
    } finally {
      setBusy("")
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (busy) return
      if (next) {
        setDestination("")
        setMentor(mentorId ?? "")
        setError("")
        setConfirmCompletion(false)
      }
      setOpen(next)
    }}>
      <DialogTrigger asChild><Button variant="outline" size="sm">
        {canEdit ? "Manage internship" : "View internship"}
      </Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>{department ? `Current department: ${department}` : "No department assigned"}</DialogDescription>
        </DialogHeader>
        {canEdit && (
          <>
            <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault()
              void save({ action: "mentor", mentorId: mentor || null })
            }}>
              <Label htmlFor={`mentor-${id}`}>Assigned mentor</Label>
              <select id={`mentor-${id}`} value={mentor} onChange={(event) => setMentor(event.target.value)} disabled={!!busy} className={selectStyle}>
                <option value="">Unassigned</option>
                {mentorId && !mentors.some((item) => item.id === mentorId) && <option value={mentorId} disabled>Current mentor is no longer approved</option>}
                {mentors.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.headline}</option>)}
              </select>
              {mentors.length === 0 && <p className="text-sm text-muted-foreground">Approve mentors in Mentorship to make them available here.</p>}
              <Button type="submit" size="sm" disabled={!!busy || mentor === (mentorId ?? "")}>{busy === "mentor" ? "Saving…" : "Save mentor"}</Button>
            </form>
            {canTransfer && <form className="space-y-2 border-t pt-4" onSubmit={(event) => {
              event.preventDefault()
              void save({ action: "transfer", department: destination })
            }}>
              <Label htmlFor={`department-${id}`}>Transfer to another department</Label>
              <p className="text-sm text-muted-foreground">The original offer stays on file. Automatic internship chat access follows the new department. Review any older channel grants in Member Chat.</p>
              <select id={`department-${id}`} value={destination} onChange={(event) => setDestination(event.target.value)} disabled={!!busy} className={selectStyle}>
                <option value="">Choose a department</option>
                {choices.map((item) => <option key={item}>{item}</option>)}
              </select>
              {choices.length === 0 && <p className="text-sm text-muted-foreground">Add another department to an internship opening in Careers first.</p>}
              <Button type="submit" size="sm" disabled={!!busy || !destination}>{busy === "transfer" ? "Transferring…" : "Transfer intern"}</Button>
            </form>}
          </>
        )}
        {canComplete && (
          <section className="space-y-2 border-t pt-4">
            <h3 className="text-sm font-semibold">Approve completion</h3>
            <p className="text-sm text-muted-foreground">{readyToComplete
              ? "Approval marks the internship complete and issues a certificate to the intern."
              : "Approval opens on the scheduled end date once the assigned mentor recommends completion."}</p>
            {confirmCompletion ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!!busy} onClick={() => void save({ action: "complete" })}>
                  {busy === "complete" ? "Issuing…" : "Confirm and issue certificate"}
                </Button>
                <Button variant="outline" size="sm" disabled={!!busy} onClick={() => setConfirmCompletion(false)}>Cancel</Button>
              </div>
            ) : <Button size="sm" disabled={!!busy || !readyToComplete} onClick={() => setConfirmCompletion(true)}>Approve completion</Button>}
          </section>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="border-t pt-4"><InternshipActivityLog id={id} entries={activities} weekStart={weekStart} admin /></div>
        <div className="border-t pt-4"><InternshipCheckIns id={id} entries={checkIns} /></div>
        <section className="space-y-2 border-t pt-4">
          <h3 className="text-sm font-semibold">Recent transfers</h3>
          {transfers.length ? <ul className="space-y-2 text-sm">
            {transfers.map((item) => <li key={item.id}>
              <span>{item.fromDepartment ?? "Unassigned"} → {item.toDepartment}</span>
              <span className="ml-2 text-muted-foreground">{item.date}</span>
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">No transfers recorded.</p>}
        </section>
      </DialogContent>
    </Dialog>
  )
}
