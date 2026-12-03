import { redirect } from "next/navigation"
import { MemberPageHeading } from "@/components/member/page-heading"
import { HrField, HrSection } from "@/components/hr/fields"
import { HrForm } from "@/components/hr/forms"
import { getCurrentMember } from "@/lib/member/session"
import { hrDate, hrLabel, staffAccess, workdays } from "@/lib/hr"
import { internshipToday } from "@/lib/internships"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export default async function StaffWorkspace() {
  const member = await getCurrentMember()
  if (!member) redirect("/login?callbackUrl=/member/hr")
  const today = internshipToday()
  const year = today.getUTCFullYear()
  const [employee, holidays] = await Promise.all([
    prisma.hrEmployee.findUnique({ where: { memberId: member.id, ...staffAccess(today) }, include: {
      manager: { select: { name: true } },
      tasks: { orderBy: [{ done: "asc" }, { title: "asc" }] },
      requests: { orderBy: { createdAt: "desc" } },
      attendance: { orderBy: { date: "desc" }, take: 30 },
      documents: { orderBy: { title: "asc" } },
      reviews: { orderBy: { date: "desc" } },
    } }),
    prisma.hrHoliday.findMany({ where: { date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } }, orderBy: { date: "asc" } }),
  ])
  if (!employee) redirect("/member")
  const holidayDates = new Set(holidays.map((day) => hrDate(day.date)))
  const used = employee.requests.filter((request) => request.kind === "leave" && request.status === "approved" && request.startDate.getUTCFullYear() === year)
    .reduce((sum, request) => sum + workdays(request.startDate, request.endDate, holidayDates), 0)
  const canRequestLeave = !employee.endDate || employee.endDate >= today
  const pending = employee.requests.filter((request) => request.status === "pending")

  return <div className="mx-auto max-w-5xl space-y-6">
    <MemberPageHeading title="Staff workspace" description={`${employee.title} · ${employee.department}`} />
    <section aria-label="Staff at a glance" className="grid gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm sm:grid-cols-3">
      <a className="min-h-11 rounded-sm underline" href="#staff-leave"><strong>{Math.max(0, employee.annualLeaveDays - used)}</strong> leave days available</a>
      <a className="min-h-11 rounded-sm underline" href="#staff-requests"><strong>{pending.filter((request) => request.kind === "leave").length}</strong> leave requests pending</a>
      <a className="min-h-11 rounded-sm underline" href="#staff-requests"><strong>{pending.filter((request) => request.kind === "attendance_correction").length}</strong> attendance corrections pending</a>
    </section>
    <div className="grid gap-4 lg:grid-cols-2">
      <HrSection title="Employment and contact">
        <dl className="space-y-2 text-sm">
          <div><dt className="font-semibold">Reporting manager</dt><dd>{employee.manager?.name ?? "Awaiting assignment"}</dd></div>
          <div><dt className="font-semibold">Employment dates</dt><dd>{hrDate(employee.startDate)}{employee.endDate && ` to ${hrDate(employee.endDate)}`}</dd></div>
        </dl>
        <HrForm action="contact" label="Save contact number" member><HrField label="Contact number" name="phone" type="tel" value={employee.phone ?? ""} required={false} /></HrForm>
      </HrSection>
      <HrSection title="Employment checklist">
        {["onboarding", "offboarding"].map((phase) => {
          const tasks = employee.tasks.filter((task) => task.phase === phase)
          if (!tasks.length) return null
          return <div key={phase} className="space-y-2">
            <h3 className="text-sm font-semibold capitalize">{phase}</h3>
            <ul className="divide-y text-sm">{tasks.map((task) => <li key={task.id} className="space-y-2 py-2">
              <p>{task.title} · {task.done ? "Complete" : "Open"}</p>
              {!task.done && phase === "onboarding" && <HrForm action="complete" label="Mark complete" values={{ taskId: task.id }} member />}
            </li>)}</ul>
          </div>
        })}
      </HrSection>
      <HrSection title="Leave" id="staff-leave">
        <p className="text-sm"><strong>{Math.max(0, employee.annualLeaveDays - used)}</strong> of {employee.annualLeaveDays} days available in {year}</p>
        <p className="text-sm text-muted-foreground">The balance includes approved leave. Weekends and listed holidays are excluded.</p>
        {canRequestLeave && <HrForm action="request" label="Request leave" values={{ kind: "leave" }} member>
          <div className="grid gap-3 sm:grid-cols-2"><HrField label="First day" name="startDate" type="date" /><HrField label="Last day" name="endDate" type="date" /></div>
          <HrField label="Reason for leave" name="reason" multiline />
        </HrForm>}
        <details className="rounded-lg border px-3">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Holidays this year</summary>
          {holidays.length ? <ul className="divide-y text-sm">{holidays.map((day) => <li key={hrDate(day.date)} className="py-2">{hrDate(day.date)} · {day.title}</li>)}</ul>
            : <p className="pb-3 text-sm text-muted-foreground">No holidays have been added.</p>}
        </details>
      </HrSection>
      <HrSection title="Attendance">
        {employee.attendance.length ? <ul className="max-h-48 divide-y overflow-y-auto text-sm">{employee.attendance.map((entry) => <li className="py-2" key={hrDate(entry.date)}>{hrDate(entry.date)} · {hrLabel(entry.status)}</li>)}</ul>
          : <p className="text-sm text-muted-foreground">No attendance records yet.</p>}
        <HrForm action="request" label="Request attendance correction" values={{ kind: "attendance_correction" }} member>
          <HrField label="Attendance date" name="startDate" type="date" />
          <HrField label="What needs correcting?" name="reason" multiline />
        </HrForm>
      </HrSection>
      <HrSection title="Staff documents">
        {!employee.documents.length && <p className="text-sm text-muted-foreground">HR hasn’t shared any documents yet.</p>}
        <ul className="space-y-2">{employee.documents.map((document) => <li key={document.id}><a className="inline-flex min-h-11 items-center break-words text-sm text-primary underline" href={document.url} target="_blank" rel="noopener noreferrer">{document.title}</a></li>)}</ul>
      </HrSection>
      <HrSection title="Probation and follow-up reviews">
        {!employee.reviews.length && <p className="text-sm text-muted-foreground">No reviews shared yet.</p>}
        <ul className="space-y-2 text-sm">{employee.reviews.map((review) => <li key={review.id} className="space-y-1 rounded-lg border p-3">
          <p className="font-semibold">{hrDate(review.date)} · {hrLabel(review.outcome)}</p>
          <p className="whitespace-pre-wrap break-words">{review.notes}</p>
        </li>)}</ul>
      </HrSection>
    </div>
    <HrSection title="Request history" id="staff-requests">
      {!employee.requests.length && <p className="text-sm text-muted-foreground">You haven’t submitted any requests.</p>}
      <ul className="divide-y text-sm">{employee.requests.map((request) => <li key={request.id} className="space-y-2 py-3">
        <p className="font-semibold capitalize">{hrLabel(request.kind)} · {request.status}</p>
        <p>{hrDate(request.startDate)}{+request.startDate !== +request.endDate && ` to ${hrDate(request.endDate)}`}</p>
        <p className="whitespace-pre-wrap break-words">{request.reason}</p>
        {request.response && <p className="whitespace-pre-wrap break-words"><strong>HR response</strong> {request.response}</p>}
        {request.status === "pending" && <HrForm action="withdraw" label="Withdraw request" values={{ requestId: request.id }} member />}
      </li>)}</ul>
    </HrSection>
  </div>
}
