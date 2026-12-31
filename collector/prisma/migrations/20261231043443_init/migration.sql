-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('RSS_EN', 'FEAR_GREED');

-- CreateEnum
CREATE TYPE "RawItemStatus" AS ENUM ('active', 'updated', 'removed');

-- CreateEnum
CREATE TYPE "CollectorRunStatus" AS ENUM ('running', 'success', 'failed');

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastFetchAtUtc" TIMESTAMPTZ(3),
    "checkpointJson" JSONB,
    "createdAtUtc" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAtUtc" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawItem" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "publishedAtUtc" TIMESTAMPTZ(3),
    "ingestedAtUtc" TIMESTAMPTZ(3) NOT NULL,
    "availableAtUtc" TIMESTAMPTZ(3) NOT NULL,
    "status" "RawItemStatus" NOT NULL DEFAULT 'active',
    "createdAtUtc" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAtUtc" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RawItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawItemRevision" (
    "id" TEXT NOT NULL,
    "rawItemId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "publishedAtUtc" TIMESTAMPTZ(3),
    "revisionAtUtc" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RawItemRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FearGreedSnapshot" (
    "id" TEXT NOT NULL,
    "sourceCode" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "classification" TEXT,
    "observedAtUtc" TIMESTAMPTZ(3) NOT NULL,
    "ingestedAtUtc" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FearGreedSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectorRun" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "startedAtUtc" TIMESTAMPTZ(3) NOT NULL,
    "finishedAtUtc" TIMESTAMPTZ(3),
    "status" "CollectorRunStatus" NOT NULL DEFAULT 'running',
    "fetchedCount" INTEGER NOT NULL DEFAULT 0,
    "insertedCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,

    CONSTRAINT "CollectorRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Source_code_key" ON "Source"("code");

-- CreateIndex
CREATE INDEX "RawItem_contentHash_idx" ON "RawItem"("contentHash");

-- CreateIndex
CREATE INDEX "RawItem_availableAtUtc_idx" ON "RawItem"("availableAtUtc");

-- CreateIndex
CREATE UNIQUE INDEX "RawItem_sourceId_externalId_key" ON "RawItem"("sourceId", "externalId");

-- CreateIndex
CREATE INDEX "RawItemRevision_rawItemId_revisionAtUtc_idx" ON "RawItemRevision"("rawItemId", "revisionAtUtc");

-- CreateIndex
CREATE INDEX "FearGreedSnapshot_observedAtUtc_idx" ON "FearGreedSnapshot"("observedAtUtc");

-- CreateIndex
CREATE UNIQUE INDEX "FearGreedSnapshot_sourceCode_observedAtUtc_key" ON "FearGreedSnapshot"("sourceCode", "observedAtUtc");

-- CreateIndex
CREATE INDEX "CollectorRun_sourceId_startedAtUtc_idx" ON "CollectorRun"("sourceId", "startedAtUtc");

-- AddForeignKey
ALTER TABLE "RawItem" ADD CONSTRAINT "RawItem_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RawItemRevision" ADD CONSTRAINT "RawItemRevision_rawItemId_fkey" FOREIGN KEY ("rawItemId") REFERENCES "RawItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectorRun" ADD CONSTRAINT "CollectorRun_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
