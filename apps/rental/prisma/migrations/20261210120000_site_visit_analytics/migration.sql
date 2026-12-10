-- AlterTable
ALTER TABLE "SiteVisit" ADD COLUMN     "botKind" TEXT,
ADD COLUMN     "utmSource" TEXT,
ADD COLUMN     "utmMedium" TEXT,
ADD COLUMN     "utmCampaign" TEXT,
ADD COLUMN     "visitSessionId" TEXT,
ADD COLUMN     "entryChannel" TEXT,
ADD COLUMN     "entrySourceLabel" TEXT,
ADD COLUMN     "continuesVisit" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "SiteVisit_visitSessionId_idx" ON "SiteVisit"("visitSessionId");

-- Backfill bot kind from legacy isBot flag
UPDATE "SiteVisit" SET "botKind" = 'scraper' WHERE "isBot" = true AND "botKind" IS NULL;