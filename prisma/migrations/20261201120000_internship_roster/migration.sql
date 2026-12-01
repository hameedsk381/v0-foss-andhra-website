CREATE TABLE "Internship" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "department" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3) NOT NULL,
    "reviewedOffer" BOOLEAN NOT NULL DEFAULT false,
    "reviewedDates" BOOLEAN NOT NULL DEFAULT false,
    "reviewedOffice" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Internship_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Internship_applicationId_key" ON "Internship"("applicationId");
CREATE INDEX "Internship_email_idx" ON "Internship"("email");
CREATE INDEX "Internship_startDate_idx" ON "Internship"("startDate");
ALTER TABLE "Internship" ADD CONSTRAINT "Internship_applicationId_fkey"
    FOREIGN KEY ("applicationId") REFERENCES "CareerApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Internship" ("id", "applicationId", "name", "email", "title", "department", "startDate", "endDate", "acceptedAt")
SELECT a."id", a."id", a."name", lower(trim(a."email")), coalesce(o."title", 'Internship'),
       nullif(trim(o."department"), ''), a."startDate", a."endDate", a."offerAcceptedAt"
FROM "CareerApplication" a
LEFT JOIN "CareerOpening" o ON o."id" = a."openingId"
WHERE a."offerAcceptedAt" IS NOT NULL AND a."startDate" IS NOT NULL
  AND a."status" <> 'rejected'
  AND (o."type" = 'internship' OR (o."id" IS NULL AND a."offerRef" LIKE 'FOSSAP/INT/%'));
