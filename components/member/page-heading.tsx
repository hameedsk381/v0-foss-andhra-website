import type { ReactNode } from "react"

export function MemberPageHeading({ title, description, action }: {
  title: string
  description: ReactNode
  action?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-pretty text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </header>
  )
}
