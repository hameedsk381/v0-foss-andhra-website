"use client"

import { useState } from "react"
import { Check, Copy, Terminal } from "lucide-react"
import { Button } from "@/components/ui/button"

const shells = new Set(["sh", "shell", "bash", "zsh", "fish", "shell-session", "console", "powershell", "pwsh", "cmd"])

export function LessonCodeBlock({ code, language }: { code: string; language?: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle")
  const terminal = language ? shells.has(language.toLowerCase()) : false
  const label = terminal ? "Terminal" : language || "Code example"
  const Icon = copyState === "copied" ? Check : Copy

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopyState("copied")
    } catch {
      setCopyState("failed")
    }
  }

  return (
    <figure className="not-prose my-6 min-w-0 rounded-lg border border-border bg-card text-card-foreground">
      <figcaption className="flex items-center justify-between gap-3 rounded-t-lg border-b border-border bg-muted/50 px-3 py-1 sm:px-4">
        <span className="flex min-w-0 items-center gap-2 break-all text-sm font-semibold">
          {terminal && <Terminal aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />}
          {label}
        </span>
        <Button type="button" size="sm" variant="ghost" className="h-11 shrink-0 gap-2 text-primary" onClick={() => void copy()}>
          <Icon aria-hidden="true" className="h-4 w-4" />
          {copyState === "copied" ? "Copied" : terminal ? "Copy commands" : "Copy code"}
        </Button>
      </figcaption>
      <pre aria-label={terminal ? "Terminal commands" : "Code"} tabIndex={0}
        className="m-0 max-w-full overflow-x-auto rounded-b-lg p-4 text-sm leading-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:px-5">
        <code className="font-mono">{code}</code>
      </pre>
      <p role="status" className={copyState === "failed" ? "px-4 pb-3 text-sm text-destructive" : "sr-only"}>
        {copyState === "copied" ? "Copied to clipboard." : copyState === "failed" ? "Couldn’t copy. Select the text to copy it manually." : ""}
      </p>
    </figure>
  )
}
