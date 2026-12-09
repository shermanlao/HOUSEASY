-- CreateTable
CREATE TABLE "SiteVisit" (
    "id" TEXT NOT NULL,
    "visitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "app" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "userAgent" TEXT,
    "deviceHint" TEXT,
    "ipHash" TEXT,
    "isBot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SiteVisit_visitedAt_idx" ON "SiteVisit"("visitedAt");

-- CreateIndex
CREATE INDEX "SiteVisit_app_visitedAt_idx" ON "SiteVisit"("app", "visitedAt");

-- CreateIndex
CREATE INDEX "SiteVisit_ipHash_visitedAt_idx" ON "SiteVisit"("ipHash", "visitedAt");