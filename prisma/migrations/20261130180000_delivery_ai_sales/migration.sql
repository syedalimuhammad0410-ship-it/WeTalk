-- AlterTable
ALTER TABLE "DeliveryWorkspace" ADD COLUMN     "costs" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "DeliveryEstimate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "taskId" TEXT,
    "inputs" JSONB NOT NULL,
    "notes" TEXT,
    "updatedBy" TEXT NOT NULL DEFAULT 'CLAUDE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryEstimate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliverySalesMaterial" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "taskId" TEXT,
    "kind" TEXT NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "sendAfterDays" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "sentAt" TIMESTAMP(3),
    "sentTo" TEXT,
    "emailMessageId" TEXT,
    "conversationId" TEXT,
    "updatedBy" TEXT NOT NULL DEFAULT 'CLAUDE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliverySalesMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryEstimate_leadId_key" ON "DeliveryEstimate"("leadId");

-- CreateIndex
CREATE INDEX "DeliverySalesMaterial_workspaceId_status_idx" ON "DeliverySalesMaterial"("workspaceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DeliverySalesMaterial_leadId_kind_step_key" ON "DeliverySalesMaterial"("leadId", "kind", "step");

-- AddForeignKey
ALTER TABLE "DeliveryEstimate" ADD CONSTRAINT "DeliveryEstimate_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryEstimate" ADD CONSTRAINT "DeliveryEstimate_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "DeliveryLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliverySalesMaterial" ADD CONSTRAINT "DeliverySalesMaterial_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliverySalesMaterial" ADD CONSTRAINT "DeliverySalesMaterial_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "DeliveryLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

