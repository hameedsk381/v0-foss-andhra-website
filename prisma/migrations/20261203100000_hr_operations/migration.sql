-- CreateTable
CREATE TABLE "HrEmployee" (
    "id" TEXT NOT NULL,
    "memberId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "managerId" TEXT,
    "applicationId" TEXT,
    "phone" TEXT,
    "annualLeaveDays" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HrEmployee_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HrEmployee_memberId_key" ON "HrEmployee"("memberId");
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "HrChecklist" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "HrChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "response" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrAttendance" (
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "HrAttendance_pkey" PRIMARY KEY ("employeeId","date")
);

-- CreateTable
CREATE TABLE "HrHoliday" (
    "date" DATE NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "HrHoliday_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "HrDocument" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,

    CONSTRAINT "HrDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrReview" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "outcome" TEXT NOT NULL,
    "notes" TEXT NOT NULL,

    CONSTRAINT "HrReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrAudit" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_email_key" ON "HrEmployee"("email");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_applicationId_key" ON "HrEmployee"("applicationId");

-- CreateIndex
CREATE INDEX "HrChecklist_employeeId_phase_idx" ON "HrChecklist"("employeeId", "phase");

-- CreateIndex
CREATE INDEX "HrRequest_employeeId_status_idx" ON "HrRequest"("employeeId", "status");

-- CreateIndex
CREATE INDEX "HrDocument_employeeId_idx" ON "HrDocument"("employeeId");

-- CreateIndex
CREATE INDEX "HrReview_employeeId_date_idx" ON "HrReview"("employeeId", "date");

-- CreateIndex
CREATE INDEX "HrAudit_employeeId_date_idx" ON "HrAudit"("employeeId", "date");

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "HrEmployee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklist" ADD CONSTRAINT "HrChecklist_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrRequest" ADD CONSTRAINT "HrRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrAttendance" ADD CONSTRAINT "HrAttendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrDocument" ADD CONSTRAINT "HrDocument_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrReview" ADD CONSTRAINT "HrReview_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrAudit" ADD CONSTRAINT "HrAudit_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

