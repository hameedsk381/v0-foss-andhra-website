import type { ReactNode } from "react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function HrField({ label, name, value, type = "text", required = true, multiline = false }: {
  label: string; name: string; value?: string | number; type?: string; required?: boolean; multiline?: boolean
}) {
  return <label className="block space-y-1 text-sm">
    <span className="font-medium">{label}</span>
    {multiline
      ? <Textarea name={name} defaultValue={value} required={required} maxLength={2000} rows={3} />
      : <Input className="min-h-11" name={name} type={type} defaultValue={value} required={required} min={type === "number" ? 0 : undefined} max={type === "number" ? 365 : undefined} />}
  </label>
}

export function HrSelect({ label, name, value, choices }: {
  label: string; name: string; value?: string; choices: { value: string; label: string }[]
}) {
  return <label className="block space-y-1 text-sm">
    <span className="font-medium">{label}</span>
    <select aria-label={label} name={name} defaultValue={value} className="block min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
    </select>
  </label>
}

export function HrSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return <section id={id} className="min-w-0 scroll-mt-20 space-y-4 rounded-xl border bg-card p-4 sm:p-6">
    <h2 className="text-lg font-semibold">{title}</h2>
    {children}
  </section>
}
