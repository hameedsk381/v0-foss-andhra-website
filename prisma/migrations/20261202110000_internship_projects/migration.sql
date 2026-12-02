CREATE TABLE "InternshipProject" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "InternshipProjectMember" (
    "projectId" TEXT NOT NULL REFERENCES "InternshipProject"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "internshipId" TEXT NOT NULL REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InternshipProjectMember_pkey" PRIMARY KEY ("projectId", "internshipId")
);
CREATE INDEX "InternshipProjectMember_internshipId_idx" ON "InternshipProjectMember"("internshipId");

CREATE TABLE "InternshipMilestone" (
    "id" TEXT PRIMARY KEY,
    "projectId" TEXT NOT NULL REFERENCES "InternshipProject"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "title" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "InternshipMilestone_projectId_dueDate_idx" ON "InternshipMilestone"("projectId", "dueDate");

ALTER TABLE "InternshipTask" ADD COLUMN "blocker" TEXT,
    ADD COLUMN "milestoneId" TEXT REFERENCES "InternshipMilestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "InternshipTask_milestoneId_idx" ON "InternshipTask"("milestoneId");
