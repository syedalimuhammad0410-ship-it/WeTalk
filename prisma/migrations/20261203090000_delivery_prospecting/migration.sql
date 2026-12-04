-- AlterTable
ALTER TABLE "DeliveryLead" ADD COLUMN     "facility" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "lastVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "osmRef" TEXT,
ADD COLUMN     "photos" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "researchAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "researchError" TEXT,
ADD COLUMN     "researchStage" TEXT NOT NULL DEFAULT 'DONE',
ADD COLUMN     "runId" TEXT;

-- CreateTable
CREATE TABLE "DeliveryProspectRun" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "cities" JSONB NOT NULL,
    "industries" JSONB NOT NULL,
    "concurrency" INTEGER NOT NULL DEFAULT 4,
    "cursor" JSONB NOT NULL DEFAULT '[]',
    "discovered" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "completed" INTEGER NOT NULL DEFAULT 0,
    "qualified" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastTickAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdById" TEXT,

    CONSTRAINT "DeliveryProspectRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeliveryProspectRun_workspaceId_startedAt_idx" ON "DeliveryProspectRun"("workspaceId", "startedAt");

-- AddForeignKey
ALTER TABLE "DeliveryProspectRun" ADD CONSTRAINT "DeliveryProspectRun_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

