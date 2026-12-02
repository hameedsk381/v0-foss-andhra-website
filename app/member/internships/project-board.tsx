import { Badge } from "@/components/ui/badge"
import { formatLongDate } from "@/lib/internship-offer"

type BoardTask = {
  id: string
  title: string
  status: string
  dueDate: Date
  blocker: string | null
  milestoneId: string | null
  assignee?: string
}

type BoardProject = {
  id: string
  name: string
  goal: string
  archivedAt: Date | null
  milestones: { id: string; title: string; dueDate: Date }[]
}

const columns = [
  { label: "To do", statuses: ["todo"] },
  { label: "In progress", statuses: ["in_progress", "changes_requested"] },
  { label: "In review", statuses: ["in_review"] },
  { label: "Done", statuses: ["done"] },
]

export function InternshipProjectBoard({ projects, tasks, today, teamView }: {
  projects: BoardProject[]
  tasks: BoardTask[]
  today: Date
  teamView?: boolean
}) {
  if (!projects.length) return null
  return (
    <section className="space-y-4" aria-label={teamView ? "Projects for assigned interns" : "My projects"}>
      <h2 className="text-xl font-semibold">{teamView ? "Projects for your interns" : "My projects"}</h2>
      {projects.map((project) => {
        const milestoneIds = new Set(project.milestones.map((milestone) => milestone.id))
        const projectTasks = tasks.filter((task) => task.milestoneId && milestoneIds.has(task.milestoneId))
        const done = projectTasks.filter((task) => task.status === "done").length
        const blocked = projectTasks.filter((task) => task.blocker && task.status !== "done").length
        return (
          <article key={project.id} className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <header className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-words text-lg font-semibold">{project.name}</h3>
                {project.archivedAt && <Badge variant="secondary">Archived</Badge>}
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{project.goal}</p>
              <p className="text-sm font-medium">{done} of {projectTasks.length} {teamView ? "assigned tasks" : "your tasks"} done · {blocked} blocked</p>
              {projectTasks.length > 0 && <progress className="block h-2 w-full accent-primary" aria-label={`${project.name} task progress`} value={done} max={projectTasks.length} />}
            </header>
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Milestones</h4>
              {project.milestones.length ? <ul className="divide-y rounded-lg border px-3">
                {project.milestones.map((milestone) => {
                  const items = projectTasks.filter((task) => task.milestoneId === milestone.id)
                  return <li key={milestone.id} className="flex flex-wrap justify-between gap-1 py-2 text-sm">
                    <span className="break-words font-medium">{milestone.title}</span>
                    <span className="text-muted-foreground">{formatLongDate(milestone.dueDate)} · {items.filter((task) => task.status === "done").length}/{items.length} done</span>
                  </li>
                })}
              </ul> : <p className="text-sm text-muted-foreground">No milestones planned yet.</p>}
            </div>
            {projectTasks.length > 0 && <div role="group" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Task board">
              {columns.map(({ label, statuses }) => {
                const items = projectTasks.filter((task) => statuses.includes(task.status))
                return <section key={label} className="min-w-0 space-y-2 rounded-lg bg-muted/35 p-2">
                  <h4 className="px-1 text-sm font-semibold">{label} <span className="text-muted-foreground">· {items.length}</span></h4>
                  <ul className="space-y-2">
                    {items.map((task) => <li key={task.id}>
                      <a href={`#task-${task.id}`} className="block min-h-11 space-y-1 rounded-lg border bg-card p-2 text-sm hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                        <span className="block break-words font-medium">{task.title}</span>
                        <span className="block text-muted-foreground">{task.assignee && `${task.assignee} · `}Due {formatLongDate(task.dueDate)}</span>
                        {task.status === "changes_requested" && <span className="block font-medium">Changes requested</span>}
                        {task.blocker && task.status !== "done" && <span className="block break-words text-destructive">Blocked · {task.blocker}</span>}
                        {task.dueDate < today && task.status !== "done" && <span className="block text-destructive">Overdue</span>}
                      </a>
                    </li>)}
                  </ul>
                </section>
              })}
            </div>}
          </article>
        )
      })}
    </section>
  )
}
