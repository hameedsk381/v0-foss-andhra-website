CREATE TABLE "InternshipActivity" (
    "id" TEXT NOT NULL,
    "internshipId" TEXT NOT NULL,
    "activityDate" TIMESTAMP(3) NOT NULL,
    "minutes" INTEGER NOT NULL,
    "workDone" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InternshipActivity_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InternshipActivity_minutes_check" CHECK ("minutes" BETWEEN 1 AND 1440)
);
CREATE UNIQUE INDEX "InternshipActivity_internshipId_activityDate_key" ON "InternshipActivity"("internshipId", "activityDate");
ALTER TABLE "InternshipActivity" ADD CONSTRAINT "InternshipActivity_internshipId_fkey"
    FOREIGN KEY ("internshipId") REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE;
