CREATE TABLE "InternshipTask" (
    "id" TEXT NOT NULL,
    "internshipId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "deliverable" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'todo',
    "progress" TEXT,
    "evidenceUrl" TEXT,
    "feedback" TEXT,
    "progressUpdatedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InternshipTask_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InternshipTask_status_check" CHECK ("status" IN ('todo', 'in_progress', 'in_review', 'changes_requested', 'done')),
    CONSTRAINT "InternshipTask_internshipId_fkey" FOREIGN KEY ("internshipId") REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "InternshipTask_internshipId_dueDate_idx" ON "InternshipTask"("internshipId", "dueDate");
ALTER TABLE "InternshipActivity" ADD COLUMN "taskId" TEXT;
ALTER TABLE "InternshipActivity" ADD CONSTRAINT "InternshipActivity_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "InternshipTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;
