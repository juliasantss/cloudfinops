-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'ANALYST', 'VIEWER');

-- CreateEnum
CREATE TYPE "ViewProfile" AS ENUM ('EXECUTIVE', 'FINOPS', 'ENGINEERING');

-- CreateEnum
CREATE TYPE "Provider" AS ENUM ('AWS', 'AZURE', 'GCP');

-- CreateEnum
CREATE TYPE "Environment" AS ENUM ('PROD', 'STAGING', 'DEV');

-- CreateEnum
CREATE TYPE "ScopeType" AS ENUM ('PROVIDER', 'ENVIRONMENT', 'SUB_ACCOUNT', 'SERVICE_CATEGORY');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "WorkflowStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "Effort" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "profile" "ViewProfile" NOT NULL DEFAULT 'FINOPS',
    "jobTitle" TEXT,
    "team" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cloud_accounts" (
    "id" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "environment" "Environment" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cloud_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charges" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "serviceName" TEXT NOT NULL,
    "serviceCategory" TEXT NOT NULL,
    "serviceSubcategory" TEXT,
    "regionId" TEXT NOT NULL,
    "regionName" TEXT,
    "billedCost" DECIMAL(14,4) NOT NULL,
    "effectiveCost" DECIMAL(14,4) NOT NULL,
    "taggedCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "untaggedCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "noOwnerCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "cloudAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resources" (
    "id" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "resourceName" TEXT,
    "resourceType" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "serviceName" TEXT NOT NULL,
    "serviceCategory" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "monthlyCost" DECIMAL(14,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cloudAccountId" TEXT NOT NULL,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_tags" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,

    CONSTRAINT "resource_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tag_policies" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "allowedValues" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tag_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scopeType" "ScopeType" NOT NULL,
    "scopeValue" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "alertThresholdPct" INTEGER NOT NULL DEFAULT 80,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anomalies" (
    "id" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "serviceName" TEXT NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL,
    "baselineCost" DECIMAL(14,4) NOT NULL,
    "observedCost" DECIMAL(14,4) NOT NULL,
    "deviationPct" DECIMAL(8,2) NOT NULL,
    "monthlyImpact" DECIMAL(14,2) NOT NULL,
    "severity" "Severity" NOT NULL,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'OPEN',
    "probableCause" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignedToId" TEXT,

    CONSTRAINT "anomalies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recommendations" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "serviceCategory" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "estimatedMonthlySavings" DECIMAL(14,2) NOT NULL,
    "priority" "Severity" NOT NULL,
    "effort" "Effort" NOT NULL,
    "risk" "Effort" NOT NULL,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignedToId" TEXT,

    CONSTRAINT "recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_catalog" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "skuName" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "unitPrice" DECIMAL(14,6) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "source" TEXT NOT NULL DEFAULT 'synthetic-snapshot',
    "capturedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "price_catalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scenarios" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "hours" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "cheapestProvider" "Provider" NOT NULL,
    "cheapestRegion" TEXT NOT NULL,
    "monthlyCost" DECIMAL(14,2) NOT NULL,
    "spread" DECIMAL(14,2) NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "savedById" TEXT NOT NULL,

    CONSTRAINT "scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_key" ON "refresh_tokens"("token");

-- CreateIndex
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");

-- CreateIndex
CREATE INDEX "refresh_tokens_token_idx" ON "refresh_tokens"("token");

-- CreateIndex
CREATE INDEX "cloud_accounts_provider_idx" ON "cloud_accounts"("provider");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_accounts_provider_accountId_key" ON "cloud_accounts"("provider", "accountId");

-- CreateIndex
CREATE INDEX "charges_month_provider_idx" ON "charges"("month", "provider");

-- CreateIndex
CREATE INDEX "charges_cloudAccountId_idx" ON "charges"("cloudAccountId");

-- CreateIndex
CREATE INDEX "charges_serviceCategory_idx" ON "charges"("serviceCategory");

-- CreateIndex
CREATE INDEX "resources_cloudAccountId_idx" ON "resources"("cloudAccountId");

-- CreateIndex
CREATE INDEX "resources_provider_idx" ON "resources"("provider");

-- CreateIndex
CREATE UNIQUE INDEX "resources_provider_resourceId_key" ON "resources"("provider", "resourceId");

-- CreateIndex
CREATE INDEX "resource_tags_key_idx" ON "resource_tags"("key");

-- CreateIndex
CREATE INDEX "resource_tags_key_value_idx" ON "resource_tags"("key", "value");

-- CreateIndex
CREATE UNIQUE INDEX "resource_tags_resourceId_key_key" ON "resource_tags"("resourceId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "tag_policies_key_key" ON "tag_policies"("key");

-- CreateIndex
CREATE INDEX "budgets_createdById_idx" ON "budgets"("createdById");

-- CreateIndex
CREATE INDEX "budgets_period_idx" ON "budgets"("period");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_name_period_key" ON "budgets"("name", "period");

-- CreateIndex
CREATE INDEX "anomalies_status_idx" ON "anomalies"("status");

-- CreateIndex
CREATE INDEX "anomalies_severity_idx" ON "anomalies"("severity");

-- CreateIndex
CREATE INDEX "anomalies_provider_serviceName_idx" ON "anomalies"("provider", "serviceName");

-- CreateIndex
CREATE INDEX "recommendations_status_idx" ON "recommendations"("status");

-- CreateIndex
CREATE INDEX "recommendations_priority_idx" ON "recommendations"("priority");

-- CreateIndex
CREATE INDEX "price_catalog_family_idx" ON "price_catalog"("family");

-- CreateIndex
CREATE UNIQUE INDEX "price_catalog_family_provider_regionId_key" ON "price_catalog"("family", "provider", "regionId");

-- CreateIndex
CREATE INDEX "scenarios_savedById_idx" ON "scenarios"("savedById");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_cloudAccountId_fkey" FOREIGN KEY ("cloudAccountId") REFERENCES "cloud_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_cloudAccountId_fkey" FOREIGN KEY ("cloudAccountId") REFERENCES "cloud_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_tags" ADD CONSTRAINT "resource_tags_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anomalies" ADD CONSTRAINT "anomalies_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_savedById_fkey" FOREIGN KEY ("savedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
