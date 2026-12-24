-- Allow blank compliance / rent due day (nullable, no default for new blanks)
ALTER TABLE "Lease" ALTER COLUMN "rentDueDay" DROP DEFAULT;
ALTER TABLE "Lease" ALTER COLUMN "stampDutyStatus" DROP NOT NULL;
ALTER TABLE "Lease" ALTER COLUMN "stampDutyStatus" DROP DEFAULT;
ALTER TABLE "Lease" ALTER COLUMN "cr109Status" DROP NOT NULL;
ALTER TABLE "Lease" ALTER COLUMN "cr109Status" DROP DEFAULT;

-- Lease document attachments (images / PDF)
CREATE TABLE "LeaseDocument" (
    "id" TEXT NOT NULL,
    "leaseId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeaseDocument_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LeaseDocument_leaseId_idx" ON "LeaseDocument"("leaseId");

ALTER TABLE "LeaseDocument" ADD CONSTRAINT "LeaseDocument_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE CASCADE ON UPDATE CASCADE;