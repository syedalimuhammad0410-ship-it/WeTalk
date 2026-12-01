-- CreateTable
CREATE TABLE "DeliveryWorkspace" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL DEFAULT '',
    "homeBase" TEXT NOT NULL DEFAULT '',
    "serviceArea" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryWorkspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppHandoff" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppHandoff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryLead" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "taskId" TEXT,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "domain" TEXT,
    "website" TEXT,
    "address" TEXT,
    "city" TEXT,
    "region" TEXT,
    "postalCode" TEXT,
    "country" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "phone" TEXT,
    "email" TEXT,
    "emailSourceUrl" TEXT,
    "contactPageUrl" TEXT,
    "industry" TEXT NOT NULL,
    "subcategory" TEXT,
    "products" TEXT,
    "shipsProducts" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "servesRegion" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "customerType" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "recurringEvidence" TEXT,
    "ownFleet" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "thirdPartyCouriers" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "deliveryInfo" TEXT,
    "locationsCount" INTEGER,
    "warehouses" JSONB NOT NULL DEFAULT '[]',
    "score" INTEGER,
    "scoreBreakdown" JSONB NOT NULL DEFAULT '[]',
    "confidence" TEXT,
    "missingInfo" JSONB NOT NULL DEFAULT '[]',
    "questions" JSONB NOT NULL DEFAULT '[]',
    "suitability" TEXT NOT NULL DEFAULT 'SUITABLE',
    "suitabilityNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryContact" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL DEFAULT 'GENERAL',
    "title" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "profileUrl" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryFact" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "taskId" TEXT,
    "field" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "confidence" INTEGER,
    "onPage" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL DEFAULT 'CLAUDE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryFact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryWorkspace_workspaceId_key" ON "DeliveryWorkspace"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "AppHandoff_tokenHash_key" ON "AppHandoff"("tokenHash");

-- CreateIndex
CREATE INDEX "AppHandoff_userId_idx" ON "AppHandoff"("userId");

-- CreateIndex
CREATE INDEX "DeliveryLead_workspaceId_score_idx" ON "DeliveryLead"("workspaceId", "score");

-- CreateIndex
CREATE INDEX "DeliveryLead_workspaceId_createdAt_idx" ON "DeliveryLead"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryLead_workspaceId_nameKey_key" ON "DeliveryLead"("workspaceId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryLead_workspaceId_domain_key" ON "DeliveryLead"("workspaceId", "domain");

-- CreateIndex
CREATE INDEX "DeliveryContact_workspaceId_idx" ON "DeliveryContact"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryContact_leadId_email_key" ON "DeliveryContact"("leadId", "email");

-- CreateIndex
CREATE INDEX "DeliveryFact_leadId_field_idx" ON "DeliveryFact"("leadId", "field");

-- CreateIndex
CREATE INDEX "DeliveryFact_workspaceId_createdAt_idx" ON "DeliveryFact"("workspaceId", "createdAt");

-- AddForeignKey
ALTER TABLE "DeliveryWorkspace" ADD CONSTRAINT "DeliveryWorkspace_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLead" ADD CONSTRAINT "DeliveryLead_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryContact" ADD CONSTRAINT "DeliveryContact_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryContact" ADD CONSTRAINT "DeliveryContact_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "DeliveryLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryFact" ADD CONSTRAINT "DeliveryFact_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryFact" ADD CONSTRAINT "DeliveryFact_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "DeliveryLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

