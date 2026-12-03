import Link from "next/link"
import { redirect } from "next/navigation"
import { HrField, HrSection, HrSelect } from "@/components/hr/fields"
import { HrForm } from "@/components/hr/forms"
import { Button } from "@/components/ui/button"
import { getHrAdmin, hrDate, hrLabel } from "@/lib/hr"
import { internshipToday } from "@/lib/internships"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

const attendance = [{ value: "present", label: "Present" }, { value: "remote", label: "Remote" }, { value: "absent", label: "Absent" }]
const phases = [{ value: "onboarding", label: "Onboarding" }, { value: "offboarding", label: "Offboarding" }]

export default async function HrAdminPage({ searchParams }: { searchParams: { employee?: string } }) {
  const actor = await getHrAdmin()
  if (!actor) redirect("/admin")
  const today = internshipToday()
  const horizon = new Date(today.getTime() + 30 * 86400000)
  const [staff, pending, holidays, candidates] = await Promise.all([
    prisma.hrEmployee.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: {
      id: true, name: true, department: true, endDate: true, onboardingDueDate: true, probationReviewDate: true,
      _count: { select: { tasks: { where: { phase: "onboarding", done: false } } } },
    } }),
    prisma.hrRequest.findMany({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, include: { employee: { select: { name: true } } } }),
    prisma.hrHoliday.findMany({ where: { date: { gte: new Date(Date.UTC(today.getUTCFullYear(), 0, 1)) } }, orderBy: { date: "asc" } }),
    prisma.careerApplication.findMany({ where: { status: { in: ["accepted", "hired"] } }, orderBy: { createdAt: "desc" },
      select: { id: true, name: true, email: true }, take: 100 }),
  ])
  const employee = typeof searchParams.employee === "string" ? await prisma.hrEmployee.findUnique({
    where: { id: searchParams.employee },
    include: {
      tasks: { orderBy: [{ done: "asc" }, { title: "asc" }] },
      attendance: { orderBy: { date: "desc" }, take: 30 },
      documents: { orderBy: { title: "asc" } },
      reviews: { orderBy: { date: "desc" } },
      requests: { orderBy: { createdAt: "desc" }, take: 30 },
      events: { orderBy: { date: "desc" }, take: 30 },
    },
  }) : null
  const values = { employeeId: employee?.id ?? "" }
  const currentStaff = staff.filter((person) => !person.endDate || person.endDate >= today)
  const overdueOnboarding = currentStaff.filter((person) => person.onboardingDueDate && person.onboardingDueDate < today && person._count.tasks > 0)
  const probationQueue = currentStaff.filter((person) => person.probationReviewDate && person.probationReviewDate <= horizon &&
    (!person.endDate || person.probationReviewDate <= person.endDate))

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="space-y-2">
      <h1 className="text-3xl font-semibold tracking-tight">Human resources</h1>
      <p className="text-sm text-muted-foreground">Manage staff records, requests, and employment milestones.</p>
      {actor.role === "admin" && <Link href="/admin/careers" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline">Open recruitment</Link>}
    </header>
    <HrSection title="Staff work queue">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><h3 className="font-medium">Overdue onboarding</h3>
          {overdueOnboarding.length ? <ul className="divide-y">{overdueOnboarding.map((person) => <li key={person.id}>
            <Link className="flex min-h-11 items-center py-2 text-sm text-primary underline" href={`/admin/hr?employee=${person.id}#staff-record`}>{person.name} · {person._count.tasks} open</Link>
          </li>)}</ul> : <p className="text-sm text-muted-foreground">No overdue onboarding.</p>}
        </div>
        <div><h3 className="font-medium">Probation reviews due in the next 30 days or overdue</h3>
          {probationQueue.length ? <ul className="divide-y">{probationQueue.map((person) => <li key={person.id}>
            <Link className="flex min-h-11 items-center py-2 text-sm text-primary underline" href={`/admin/hr?employee=${person.id}#staff-record`}>{person.name} · {person.probationReviewDate && hrDate(person.probationReviewDate)}</Link>
          </li>)}</ul> : <p className="text-sm text-muted-foreground">No scheduled reviews due.</p>}
        </div>
      </div>
    </HrSection>
    <div className="grid gap-4 lg:grid-cols-2">
      <HrSection title="Staff directory">
        <p className="text-sm text-muted-foreground">{staff.filter((person) => !person.endDate || person.endDate >= today).length} current or upcoming staff · {pending.length} pending requests</p>
        {staff.length === 0 && <p className="text-sm">Create a staff record to get started.</p>}
        <ul className="max-h-72 divide-y overflow-y-auto">
          {staff.map((person) => <li key={person.id}><Link aria-current={employee?.id === person.id ? "page" : undefined}
            className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            href={`/admin/hr?employee=${person.id}#staff-record`}>
            <span className="font-medium text-primary">{person.name}</span><span className="text-muted-foreground">{person.department}{person.endDate && person.endDate < today ? " · Departed" : ""}</span>
          </Link></li>)}
        </ul>
        <details className="rounded-lg border p-3">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Add staff member</summary>
          <HrForm action="create" label="Create staff record">
            <HrField label="Full name" name="name" />
            <HrField label="Account email" name="email" type="email" />
            <HrField label="Department" name="department" />
            <HrField label="Job title" name="title" />
            <HrField label="Start date" name="startDate" type="date" />
            <HrField label="Annual leave allowance in days" name="annualLeaveDays" type="number" value={0} />
            <HrSelect label="Accepted recruitment record" name="applicationId" choices={[{ value: "", label: "No recruitment record" }, ...candidates.map((candidate) => ({ value: candidate.id, label: `${candidate.name} · ${candidate.email}` }))]} />
          </HrForm>
        </details>
      </HrSection>
      <HrSection title="Holiday calendar">
        <ul className="max-h-64 divide-y overflow-y-auto text-sm">{holidays.map((holiday) => <li key={hrDate(holiday.date)} className="py-2">{hrDate(holiday.date)} · {holiday.title}</li>)}</ul>
        {!holidays.length && <p className="text-sm text-muted-foreground">No holidays on the calendar.</p>}
        <HrForm action="holiday" label="Save holiday">
          <HrField label="Holiday date" name="date" type="date" />
          <HrField label="Holiday name" name="title" />
        </HrForm>
      </HrSection>
    </div>
    <HrSection title="Attendance report">
      <form action="/admin/hr/attendance-report" method="get" className="flex flex-wrap items-end gap-3">
        <HrField label="Report month" name="month" type="month" value={hrDate(today).slice(0, 7)} />
        <Button className="min-h-11" type="submit">Download attendance CSV</Button>
      </form>
    </HrSection>
    <HrSection title="Requests awaiting a decision">
      {!pending.length && <p className="text-sm text-muted-foreground">No pending requests.</p>}
      {pending.map((request) => <details key={request.id} className="rounded-lg border p-3">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{request.employee.name} · {hrLabel(request.kind)} · {hrDate(request.startDate)} to {hrDate(request.endDate)}</summary>
        <p className="mb-3 whitespace-pre-wrap break-words text-sm">{request.reason}</p>
        <HrForm action="decide" label="Record decision" values={{ employeeId: request.employeeId, requestId: request.id }}>
          <HrSelect label="Decision" name="decision" choices={[{ value: "", label: "Select a decision" }, { value: "approved", label: "Approve" }, { value: "declined", label: "Decline" }]} />
          {request.kind === "attendance_correction" ? <HrSelect label="Corrected attendance status if approved" name="attendanceStatus" choices={attendance} /> : <input type="hidden" name="attendanceStatus" value="present" />}
          <HrField label="Note to employee" name="response" multiline />
        </HrForm>
      </details>)}
    </HrSection>
    {employee && <div id="staff-record" className="scroll-mt-20 space-y-4">
      <header className="space-y-1"><h2 className="text-2xl font-semibold">{employee.name}</h2><p className="break-words text-sm text-muted-foreground">{employee.email} · Started {hrDate(employee.startDate)}{employee.endDate && ` · Ends ${hrDate(employee.endDate)}`}</p></header>
      <div className="grid gap-4 lg:grid-cols-2">
        <HrSection title="Employment details">
          {employee.memberId ? <p className="text-sm">Verified member account linked</p> : <HrForm action="link" label="Link verified member account" values={values} />}
          {employee.phone && <p className="text-sm">Staff contact number {employee.phone}</p>}
          <HrForm action="edit" label="Save employment details" values={values}>
            <HrField label="Department" name="department" value={employee.department} />
            <HrField label="Job title" name="title" value={employee.title} />
            <HrSelect label="Reporting manager" name="managerId" value={employee.managerId ?? ""} choices={[{ value: "", label: "No reporting manager" }, ...staff.filter((person) => person.id !== employee.id).map((person) => ({ value: person.id, label: person.name }))]} />
            <HrField label="Annual leave allowance in days" name="annualLeaveDays" type="number" value={employee.annualLeaveDays} />
            <HrField label="Onboarding due date" name="onboardingDueDate" type="date" required={false} value={employee.onboardingDueDate ? hrDate(employee.onboardingDueDate) : ""} />
            <HrField label="Probation review date" name="probationReviewDate" type="date" required={false} value={employee.probationReviewDate ? hrDate(employee.probationReviewDate) : ""} />
          </HrForm>
        </HrSection>
        <HrSection title="Onboarding and offboarding">
          <ul className="divide-y text-sm">{employee.tasks.map((task) => <li key={task.id} className="space-y-2 py-2">
            <p>{task.title} · {task.phase} · {task.done ? "Complete" : "Open"}</p>
            {!task.done && <HrForm action="complete" label="Mark complete" values={{ ...values, taskId: task.id }} />}
          </li>)}</ul>
          <HrForm action="task" label="Add checklist item" values={values}>
            <HrField label="Checklist item" name="title" />
            <HrSelect label="Phase" name="phase" choices={phases} />
          </HrForm>
          {!employee.endDate && <details className="rounded-lg border p-3">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Schedule offboarding</summary>
            <HrForm action="offboard" label="Set end date and start offboarding" values={values}>
              <p className="text-sm text-muted-foreground">Adds the offboarding checklist and declines pending requests beyond the end date.</p>
              <HrField label="Employment end date" name="endDate" type="date" />
            </HrForm>
          </details>}
        </HrSection>
        <HrSection title="Attendance">
          <ul className="max-h-48 divide-y overflow-y-auto text-sm">{employee.attendance.map((entry) => <li className="py-2" key={hrDate(entry.date)}>{hrDate(entry.date)} · {hrLabel(entry.status)}</li>)}</ul>
          <HrForm action="record" label="Save attendance" values={values}>
            <HrField label="Attendance date" name="date" type="date" value={hrDate(today)} />
            <HrSelect label="Attendance status" name="attendanceStatus" choices={attendance} />
          </HrForm>
        </HrSection>
        <HrSection title="Staff documents">
          <ul className="space-y-2 text-sm">{employee.documents.map((document) => <li key={document.id}><a href={document.url} target="_blank" rel="noopener noreferrer" className="break-words text-primary underline">{document.title}</a></li>)}</ul>
          <p className="text-sm text-muted-foreground">Share a link from your document system that grants access to this employee.</p>
          <HrForm action="document" label="Share document link" values={values}>
            <HrField label="Document title" name="title" /><HrField label="HTTPS document link" name="url" type="url" />
          </HrForm>
        </HrSection>
        <HrSection title="Probation and follow-up reviews">
          <ul className="space-y-2 text-sm">{employee.reviews.map((review) => <li key={review.id} className="whitespace-pre-wrap break-words">{hrDate(review.date)} · {hrLabel(review.outcome)} · {review.notes}</li>)}</ul>
          <HrForm action="review" label="Share review with employee" values={values}>
            <HrField label="Review date" name="date" type="date" value={hrDate(today)} />
            <HrSelect label="Outcome" name="outcome" choices={[{ value: "confirmed", label: "Probation confirmed" }, { value: "extended", label: "Probation extended" }, { value: "follow_up", label: "Follow-up required" }]} />
            <HrField label="Employee-visible review notes" name="notes" multiline />
          </HrForm>
        </HrSection>
        <HrSection title="Recent audit history">
          <ol className="space-y-2 text-sm">{employee.events.map((event) => <li key={event.id} className="break-words">{hrDate(event.date)} · {hrLabel(event.action)} · {event.actor}</li>)}</ol>
        </HrSection>
        <HrSection title="Recent staff requests">
          {employee.requests.length ? <ul className="divide-y text-sm">{employee.requests.map((request) => <li key={request.id} className="space-y-1 py-3">
            <p className="font-medium capitalize">{hrLabel(request.kind)} · {request.status}</p>
            <p>{hrDate(request.startDate)} to {hrDate(request.endDate)}</p>
            <p className="whitespace-pre-wrap break-words">{request.reason}</p>
            {request.response && <p className="whitespace-pre-wrap break-words text-muted-foreground">{request.response}</p>}
          </li>)}</ul> : <p className="text-sm text-muted-foreground">No requests for this employee.</p>}
        </HrSection>
      </div>
    </div>}
  </div>
}
