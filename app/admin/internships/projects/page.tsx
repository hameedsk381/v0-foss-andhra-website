import Link from "next/link"
import { redirect } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { canManageInternships } from "@/lib/auth/roles"
import { requireAdminSession } from "@/lib/auth/admin"
import { internshipToday, internshipWeekStart } from "@/lib/internships"
import { formatLongDate } from "@/lib/internship-offer"
import { prisma } from "@/lib/prisma"
import { ProjectForm } from "./project-form"

export const dynamic = "force-dynamic"

export default async function InternshipProjectsPage() {
  const { session, authError } = await requireAdminSession(["admin", "editor", "viewer", "internship_manager"])
  if (authError) redirect(authError.status === 401 ? "/admin/login" : "/admin")
  const role = (session?.user as { role?: string } | undefined)?.role?.toLowerCase()
  const canManage = canManageInternships(role)
  const today = internshipToday()
  const weekStart = internshipWeekStart(today)
  const [projects, eligible] = await Promise.all([
    prisma.internshipProject.findMany({
      orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
      include: {
        milestones: { orderBy: { dueDate: "asc" }, include: {
          tasks: { orderBy: { dueDate: "asc" }, select: { id: true, title: true, status: true, blocker: true, dueDate: true, internship: { select: { name: true } } } },
        } },
        members: { include: { internship: { select: {
          id: true, name: true, mentor: { select: { name: true } },
          checkIns: { where: { weekStart }, select: { workDone: true, nextSteps: true, blockers: true, feedbackAt: true } },
        } } } },
      },
    }),
    canManage ? prisma.internship.findMany({
      where: {
        completedAt: null, cancelledAt: null,
        AND: [
          { OR: [{ endDate: null }, { endDate: { gte: today } }] },
          { OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }] },
        ],
      },
      select: { id: true, name: true, department: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
    }) : [],
  ])
  const date = today.toISOString().slice(0, 10)

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link href="/admin/internships" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">Back to internships</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Internship projects</h1>
        <p className="text-sm text-muted-foreground">Set project goals, plan milestones, and track work across the roster.</p>
      </header>
      {canManage && <details className="rounded-xl border bg-card">
        <summary className="min-h-11 cursor-pointer p-4 font-semibold">Create a project</summary>
        <div className="border-t p-4">
          <ProjectForm action="create" label="Create project">
            <label className="block space-y-1 text-sm">Project name<Input name="name" required maxLength={120} /></label>
            <label className="block space-y-1 text-sm">Project goal<Textarea name="goal" required rows={3} maxLength={2000} /></label>
          </ProjectForm>
        </div>
      </details>}
      {projects.length === 0 && <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">No internship projects yet.</p>}
      {projects.map((project) => {
        const tasks = project.milestones.flatMap((milestone) => milestone.tasks)
        const done = tasks.filter((task) => task.status === "done").length
        const blocked = tasks.filter((task) => task.blocker && task.status !== "done").length
        const overdue = tasks.filter((task) => task.status !== "done" && task.dueDate < today).length
        const eligibleMembers = eligible.filter((internship) => !project.members.some((member) => member.internshipId === internship.id))
        return (
          <article key={project.id} className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
            <header className="space-y-2">
              <div className="flex flex-wrap items-center gap-2"><h2 className="break-words text-xl font-semibold">{project.name}</h2>
                <Badge variant="secondary">{project.archivedAt ? "Archived" : "Active"}</Badge>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{project.goal}</p>
              <p className="text-sm">{done} of {tasks.length} tasks done · {blocked} blocked · {overdue} overdue</p>
            </header>
            <section className="space-y-2">
              <h3 className="font-semibold">Milestones</h3>
              {project.milestones.length ? <ul className="divide-y rounded-lg border px-3">
                {project.milestones.map((milestone) => <li key={milestone.id} className="space-y-2 py-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="break-words font-medium">{milestone.title}</span>
                    <span className="text-muted-foreground">{formatLongDate(milestone.dueDate)} · {milestone.tasks.filter((task) => task.status === "done").length}/{milestone.tasks.length} done</span>
                  </div>
                  {milestone.tasks.length > 0 && <details>
                    <summary className="min-h-11 cursor-pointer py-2 text-primary">View milestone tasks</summary>
                    <ul className="divide-y rounded-lg border px-3">
                      {milestone.tasks.map((task) => <li key={task.id} className="space-y-1 py-2">
                        <p className="break-words font-medium">{task.title}</p>
                        <p className="text-muted-foreground">{task.internship.name} · {task.status.replaceAll("_", " ")} · Due {formatLongDate(task.dueDate)}</p>
                        {task.blocker && <p className="break-words text-destructive">{task.blocker}</p>}
                      </li>)}
                    </ul>
                  </details>}
                  {canManage && !project.archivedAt && <details>
                    <summary className="min-h-11 cursor-pointer py-2 text-primary">Edit milestone</summary>
                    <ProjectForm action="edit_milestone" projectId={project.id} label="Save milestone" quiet>
                      <input type="hidden" name="milestoneId" value={milestone.id} />
                      <label className="block space-y-1 text-sm">Milestone name<Input name="title" defaultValue={milestone.title} required maxLength={120} /></label>
                      <label className="block space-y-1 text-sm">Due date<Input name="dueDate" type="date" defaultValue={milestone.dueDate.toISOString().slice(0, 10)} required /></label>
                    </ProjectForm>
                  </details>}
                </li>)}
              </ul> : <p className="text-sm text-muted-foreground">No milestones yet.</p>}
            </section>
            <details className="rounded-lg border">
              <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">Roster and weekly reports · {project.members.length} interns</summary>
              <ul className="divide-y px-3">
                {project.members.map(({ internship }) => {
                  const report = internship.checkIns[0]
                  return <li key={internship.id} className="space-y-2 py-3 text-sm">
                    <Link href={`/admin/internships?q=${encodeURIComponent(internship.name)}`} className="font-semibold text-primary hover:underline">{internship.name}</Link>
                    <p className="text-muted-foreground">{internship.mentor?.name ?? "Mentor unassigned"} · {report ? report.feedbackAt ? "Check-in reviewed" : "Check-in submitted" : "No check-in this week"}</p>
                    {report && <div className="space-y-1 whitespace-pre-wrap break-words">
                      <p><strong>Progress:</strong> {report.workDone}</p><p><strong>Next:</strong> {report.nextSteps}</p>
                      {report.blockers && <p className="text-destructive"><strong>Blockers:</strong> {report.blockers}</p>}
                    </div>}
                    {canManage && !project.archivedAt && <ProjectForm action="remove" projectId={project.id} label="Remove from project" quiet>
                      <input type="hidden" name="internshipId" value={internship.id} />
                    </ProjectForm>}
                  </li>
                })}
              </ul>
            </details>
            {canManage && !project.archivedAt && <div className="grid gap-3 sm:grid-cols-2">
              <details className="rounded-lg border p-3">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Add milestone</summary>
                <ProjectForm action="milestone" projectId={project.id} label="Add milestone">
                  <label className="block space-y-1 text-sm">Milestone name<Input name="title" required maxLength={120} /></label>
                  <label className="block space-y-1 text-sm">Due date<Input name="dueDate" type="date" min={date} required /></label>
                </ProjectForm>
              </details>
              <details className="rounded-lg border p-3">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Add intern</summary>
                {eligibleMembers.length ? <ProjectForm action="enroll" projectId={project.id} label="Add to project">
                  <label className="block space-y-1 text-sm">Intern<select name="internshipId" className="block min-h-11 w-full rounded-md border bg-background px-2" required defaultValue="">
                    <option value="" disabled>Select an intern</option>
                    {eligibleMembers.map((internship) => <option key={internship.id} value={internship.id}>{internship.name}{internship.department ? ` · ${internship.department}` : ""}</option>)}
                  </select></label>
                </ProjectForm> : <p className="text-sm text-muted-foreground">No eligible interns to add.</p>}
              </details>
            </div>}
            {canManage && !project.archivedAt && <details className="rounded-lg border p-3">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Edit project details</summary>
              <ProjectForm action="edit" projectId={project.id} label="Save project details">
                <label className="block space-y-1 text-sm">Project name<Input name="name" defaultValue={project.name} required maxLength={120} /></label>
                <label className="block space-y-1 text-sm">Project goal<Textarea name="goal" defaultValue={project.goal} required rows={3} maxLength={2000} /></label>
              </ProjectForm>
            </details>}
            {canManage && <ProjectForm action={project.archivedAt ? "reopen" : "archive"} projectId={project.id} label={project.archivedAt ? "Reopen project" : "Archive project"} quiet />}
          </article>
        )
      })}
      <Button asChild variant="outline"><Link href="/admin/internships">Open internship roster</Link></Button>
    </div>
  )
}
