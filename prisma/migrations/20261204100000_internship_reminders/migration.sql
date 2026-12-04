CREATE TABLE "InternshipReminder" (
    "internshipId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "period" DATE NOT NULL,
    "portalCreatedAt" TIMESTAMP(3),
    "emailLeaseUntil" TIMESTAMP(3),
    "emailSentAt" TIMESTAMP(3),
    CONSTRAINT "InternshipReminder_pkey" PRIMARY KEY ("internshipId", "kind", "period"),
    CONSTRAINT "InternshipReminder_internshipId_fkey" FOREIGN KEY ("internshipId") REFERENCES "Internship"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
