-- CreateTable
CREATE TABLE "DeliveryClient" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "website" TEXT,
    "address" TEXT,
    "city" TEXT,
    "region" TEXT,
    "postalCode" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "contacts" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryContract" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reference" TEXT,
    "monthlyValue" DOUBLE PRECISION NOT NULL,
    "valueBasis" TEXT NOT NULL DEFAULT 'CUSTOMER_PROVIDED',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "renewalDate" TIMESTAMP(3),
    "paymentTerms" TEXT NOT NULL DEFAULT '',
    "serviceRequirements" TEXT NOT NULL DEFAULT '',
    "locations" JSONB NOT NULL DEFAULT '[]',
    "driversRequired" INTEGER NOT NULL DEFAULT 0,
    "vehiclesRequired" INTEGER NOT NULL DEFAULT 0,
    "reminderDays" INTEGER NOT NULL DEFAULT 30,
    "notes" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "renewedFromId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryDocument" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contractId" TEXT,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CONTRACT',
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryClient_leadId_key" ON "DeliveryClient"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryClient_workspaceId_nameKey_key" ON "DeliveryClient"("workspaceId", "nameKey");

-- CreateIndex
CREATE INDEX "DeliveryContract_workspaceId_startDate_idx" ON "DeliveryContract"("workspaceId", "startDate");

-- CreateIndex
CREATE INDEX "DeliveryContract_clientId_idx" ON "DeliveryContract"("clientId");

-- CreateIndex
CREATE INDEX "DeliveryDocument_workspaceId_createdAt_idx" ON "DeliveryDocument"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryDocument_contractId_idx" ON "DeliveryDocument"("contractId");

-- AddForeignKey
ALTER TABLE "DeliveryClient" ADD CONSTRAINT "DeliveryClient_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryClient" ADD CONSTRAINT "DeliveryClient_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "DeliveryLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryContract" ADD CONSTRAINT "DeliveryContract_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryContract" ADD CONSTRAINT "DeliveryContract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "DeliveryClient"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryDocument" ADD CONSTRAINT "DeliveryDocument_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryDocument" ADD CONSTRAINT "DeliveryDocument_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "DeliveryContract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

