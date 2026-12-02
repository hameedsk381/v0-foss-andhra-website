"use client"

import { useEffect, useState } from "react"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export function InstallWorkspace() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [instructions, setInstructions] = useState(false)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches)
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as InstallEvent)
    }
    const onInstall = () => setInstalled(true)
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstall)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstall)
    }
  }, [])

  async function install() {
    if (!prompt) {
      setInstructions(!instructions)
      return
    }
    setPending(true)
    try {
      await prompt.prompt()
      const { outcome } = await prompt.userChoice
      if (outcome === "accepted") setInstalled(true)
    } catch {
      setInstructions(true)
    } finally {
      setPrompt(null)
      setPending(false)
    }
  }

  if (installed) return null

  return (
    <div className="space-y-2">
      <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={pending} onClick={() => void install()}>
        <Download className="mr-2 h-4 w-4" /> Install workspace
      </Button>
      {instructions && <p role="status" className="max-w-sm text-sm text-muted-foreground">
        In Chrome or Edge, reload this page and look for the install icon in the address bar or the app installation option in the browser menu.
      </p>}
    </div>
  )
}
