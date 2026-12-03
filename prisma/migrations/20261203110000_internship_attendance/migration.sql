CREATE TABLE "InternshipAttendance" (
    "id" TEXT NOT NULL,
    "internshipId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "clockIn" TIMESTAMP(3),
    "clockOut" TIMESTAMP(3),
    "requestedIn" TIMESTAMP(3),
    "requestedOut" TIMESTAMP(3),
    "reason" TEXT,
    "correction" TEXT,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "InternshipAttendance_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InternshipAttendance_internshipId_fkey" FOREIGN KEY ("internshipId") REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InternshipAttendance_clock_check" CHECK ("clockOut" IS NULL OR ("clockIn" IS NOT NULL AND "clockOut" >= "clockIn")),
    CONSTRAINT "InternshipAttendance_correction_check" CHECK ("correction" IN ('pending', 'approved', 'declined'))
);
CREATE UNIQUE INDEX "InternshipAttendance_internshipId_date_key" ON "InternshipAttendance"("internshipId", "date");
CREATE INDEX "InternshipAttendance_internshipId_correction_idx" ON "InternshipAttendance"("internshipId", "correction");
