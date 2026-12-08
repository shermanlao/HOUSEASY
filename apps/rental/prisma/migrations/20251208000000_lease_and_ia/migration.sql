-- Lease + IA fields (ported from RentalEasy main)

-- User: bilingual names + contact for tenancy agreement
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "nameChinese" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "nameEnglish" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "contact" TEXT;

-- Property archive
ALTER TABLE "Property" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);

-- Tenant: whole-unit flag + optional rent/start (HOUSEASY keeps roomId + isActive)
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "isWholeUnit" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "startDate" TIMESTAMP(3);
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "monthlyRent" DOUBLE PRECISION;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Statement: lease link + optional doc fields
ALTER TABLE "Statement" ADD COLUMN IF NOT EXISTS "documentNo" TEXT;
ALTER TABLE "Statement" ADD COLUMN IF NOT EXISTS "paymentDate" TIMESTAMP(3);
ALTER TABLE "Statement" ADD COLUMN IF NOT EXISTS "monthlyRent" DOUBLE PRECISION;
ALTER TABLE "Statement" ADD COLUMN IF NOT EXISTS "leaseId" TEXT;

-- Receipt document number (optional)
ALTER TABLE "Receipt" ADD COLUMN IF NOT EXISTS "documentNo" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Statement_documentNo_key" ON "Statement"("documentNo");
CREATE UNIQUE INDEX IF NOT EXISTS "Receipt_documentNo_key" ON "Receipt"("documentNo");

-- Lease table
CREATE TABLE IF NOT EXISTS "Lease" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "issueDate" TIMESTAMP(3),
    "signDate" TIMESTAMP(3),
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "duration" TEXT,
    "reading" JSONB,
    "equipment" JSONB,
    "landlord" JSONB,
    "tenant" JSONB,
    "rent" DOUBLE PRECISION,
    "deposit" DOUBLE PRECISION,
    "remarks" TEXT,
    "schedule2" JSONB,
    "rentDueDay" INTEGER DEFAULT 1,
    "stampDutyStatus" TEXT NOT NULL DEFAULT 'not_started',
    "cr109Status" TEXT NOT NULL DEFAULT 'not_started',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lease_pkey" PRIMARY KEY ("id")
);

-- Payment table (owner bank details for lease print)
CREATE TABLE IF NOT EXISTS "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bank" TEXT,
    "account" TEXT,
    "beneficiaryNameChinese" TEXT,
    "beneficiaryNameEnglish" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "Lease" ADD CONSTRAINT "Lease_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Lease" ADD CONSTRAINT "Lease_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Statement" ADD CONSTRAINT "Statement_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;