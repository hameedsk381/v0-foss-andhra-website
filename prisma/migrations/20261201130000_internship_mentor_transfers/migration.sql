ALTER TABLE "Internship" ADD COLUMN "mentorId" TEXT;
CREATE INDEX "Internship_mentorId_idx" ON "Internship"("mentorId");
ALTER TABLE "Internship" ADD CONSTRAINT "Internship_mentorId_fkey"
    FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "InternshipTransfer" (
    "id" TEXT NOT NULL,
    "internshipId" TEXT NOT NULL,
    "fromDepartment" TEXT,
    "toDepartment" TEXT NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InternshipTransfer_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InternshipTransfer_internshipId_changedAt_idx" ON "InternshipTransfer"("internshipId", "changedAt");
ALTER TABLE "InternshipTransfer" ADD CONSTRAINT "InternshipTransfer_internshipId_fkey"
    FOREIGN KEY ("internshipId") REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE;
