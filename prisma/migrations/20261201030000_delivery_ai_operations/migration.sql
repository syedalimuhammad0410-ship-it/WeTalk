-- CreateTable
CREATE TABLE "DeliveryEmployee" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "position" TEXT NOT NULL DEFAULT 'Driver',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3),
    "payRate" DOUBLE PRECISION,
    "payType" TEXT NOT NULL DEFAULT 'HOURLY',
    "licenceClass" TEXT,
    "licenceExpiry" TIMESTAMP(3),
    "insuranceVerifiedAt" TIMESTAMP(3),
    "qualifications" TEXT NOT NULL DEFAULT '',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryVehicle" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "registration" TEXT,
    "type" TEXT NOT NULL DEFAULT 'Van',
    "capacity" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "insurer" TEXT,
    "insuranceExpiry" TIMESTAMP(3),
    "nextMaintenanceAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryMaintenance" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryMaintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryAvailability" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "ownerType" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryShift" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "employeeId" TEXT,
    "vehicleId" TEXT,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "overrides" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryShift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryEmployee_workspaceId_code_key" ON "DeliveryEmployee"("workspaceId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryVehicle_workspaceId_code_key" ON "DeliveryVehicle"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "DeliveryMaintenance_vehicleId_date_idx" ON "DeliveryMaintenance"("vehicleId", "date");

-- CreateIndex
CREATE INDEX "DeliveryAvailability_workspaceId_ownerId_idx" ON "DeliveryAvailability"("workspaceId", "ownerId");

-- CreateIndex
CREATE INDEX "DeliveryShift_workspaceId_start_idx" ON "DeliveryShift"("workspaceId", "start");

-- CreateIndex
CREATE INDEX "DeliveryShift_contractId_idx" ON "DeliveryShift"("contractId");

-- AddForeignKey
ALTER TABLE "DeliveryEmployee" ADD CONSTRAINT "DeliveryEmployee_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryVehicle" ADD CONSTRAINT "DeliveryVehicle_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryMaintenance" ADD CONSTRAINT "DeliveryMaintenance_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryMaintenance" ADD CONSTRAINT "DeliveryMaintenance_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "DeliveryVehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryAvailability" ADD CONSTRAINT "DeliveryAvailability_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryShift" ADD CONSTRAINT "DeliveryShift_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

