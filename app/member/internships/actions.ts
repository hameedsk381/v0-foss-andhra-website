"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { INTERNSHIP_TASKS } from "@/lib/internships"
import { getCurrentMember } from "@/lib/member/session"
import { prisma } from "@/lib/prisma"

const taskUpdate = z.object({
  id: z.string().min(1).max(100),
  task: z.enum(INTERNSHIP_TASKS),
  done: z.enum(["true", "false"]),
})

export async function updateOnboardingTask(form: FormData) {
  const member = await getCurrentMember()
  if (!member) redirect("/login")

  const parsed = taskUpdate.safeParse({ id: form.get("id"), task: form.get("task"), done: form.get("done") })
  if (!parsed.success) return
  const { id, task, done } = parsed.data
  await prisma.internship.updateMany({
    where: {
      id,
      email: member.email.trim().toLowerCase(),
      completedAt: null,
      cancelledAt: null,
      OR: [{ applicationId: null }, { application: { status: { not: "rejected" } } }],
    },
    data: { [task]: done === "true" },
  })
  revalidatePath("/member/internships")
}
