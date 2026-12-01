ALTER TABLE "Internship"
    ADD COLUMN "recommendedAt" TIMESTAMP(3),
    ADD COLUMN "completedAt" TIMESTAMP(3),
    ADD COLUMN "certificateId" TEXT;
CREATE UNIQUE INDEX "Internship_certificateId_key" ON "Internship"("certificateId");
ALTER TABLE "Internship" ADD CONSTRAINT "Internship_certificateId_fkey"
    FOREIGN KEY ("certificateId") REFERENCES "Certificate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "InternshipCheckIn" (
    "id" TEXT NOT NULL,
    "internshipId" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "workDone" TEXT NOT NULL,
    "nextSteps" TEXT NOT NULL,
    "blockers" TEXT,
    "feedback" TEXT,
    "feedbackBy" TEXT,
    "feedbackAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InternshipCheckIn_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InternshipCheckIn_internshipId_weekStart_key" ON "InternshipCheckIn"("internshipId", "weekStart");
ALTER TABLE "InternshipCheckIn" ADD CONSTRAINT "InternshipCheckIn_internshipId_fkey"
    FOREIGN KEY ("internshipId") REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE;
