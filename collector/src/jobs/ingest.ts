import { createHash } from "node:crypto";

import { CollectorRunStatus, PrismaClient, RawItemStatus } from "@prisma/client";

import type { NormalizedItem, SourceAdapter } from "../sources/types.js";

const RETRY_ATTEMPTS = 3;

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < RETRY_ATTEMPTS) await delay(500 * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}

function hashItem(item: NormalizedItem): string {
  const canonical = JSON.stringify({
    url: item.url,
    title: item.title,
    rawText: item.rawText,
    language: item.language,
    publishedAtUtc: item.publishedAtUtc?.toISOString() ?? null,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function availableAtUtc(publishedAtUtc: Date | null, ingestedAtUtc: Date): Date {
  return publishedAtUtc && publishedAtUtc > ingestedAtUtc ? publishedAtUtc : ingestedAtUtc;
}

async function saveItem(
  prisma: PrismaClient,
  sourceId: string,
  item: NormalizedItem,
  ingestedAtUtc: Date,
): Promise<boolean> {
  const contentHash = hashItem(item);
  const current = await prisma.rawItem.findUnique({
    where: { sourceId_externalId: { sourceId, externalId: item.externalId } },
  });

  if (!current) {
    try {
      await prisma.rawItem.create({
        data: {
          sourceId,
          externalId: item.externalId,
          contentHash,
          url: item.url,
          title: item.title,
          rawText: item.rawText,
          language: item.language,
          publishedAtUtc: item.publishedAtUtc,
          ingestedAtUtc,
          availableAtUtc: availableAtUtc(item.publishedAtUtc, ingestedAtUtc),
        },
      });
      return true;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        return false;
      }
      throw error;
    }
  }

  if (current.contentHash === contentHash) return false;

  await prisma.$transaction(async (tx) => {
    await tx.rawItemRevision.create({
      data: {
        rawItemId: current.id,
        contentHash: current.contentHash,
        url: current.url,
        title: current.title,
        rawText: current.rawText,
        language: current.language,
        publishedAtUtc: current.publishedAtUtc,
      },
    });
    await tx.rawItem.update({
      where: { id: current.id },
      data: {
        contentHash,
        url: item.url,
        title: item.title,
        rawText: item.rawText,
        language: item.language,
        publishedAtUtc: item.publishedAtUtc,
        ingestedAtUtc,
        availableAtUtc: availableAtUtc(item.publishedAtUtc, ingestedAtUtc),
        status: RawItemStatus.updated,
      },
    });
  });
  return false;
}

function getCursor(checkpointJson: unknown): string | null {
  if (typeof checkpointJson !== "object" || checkpointJson === null || !("cursor" in checkpointJson)) {
    return null;
  }
  const cursor = checkpointJson.cursor;
  return typeof cursor === "string" ? cursor : null;
}

export interface IngestSummary {
  sourceCount: number;
  failedCount: number;
  insertedCount: number;
}

export async function ingestSources(
  prisma: PrismaClient,
  adapters: SourceAdapter[],
): Promise<IngestSummary> {
  let failedCount = 0;
  let totalInsertedCount = 0;

  for (const adapter of adapters) {
    if (!adapter.isConfigured()) continue;

    const source = await prisma.source.upsert({
      where: { code: adapter.code },
      create: { code: adapter.code, name: adapter.name, kind: adapter.kind, enabled: true },
      update: { name: adapter.name, kind: adapter.kind, enabled: true },
    });
    const startedAtUtc = new Date();
    const run = await prisma.collectorRun.create({
      data: { sourceId: source.id, startedAtUtc, status: CollectorRunStatus.running },
    });

    let fetchedCount = 0;
    let insertedCount = 0;
    try {
      const batch = await withRetry(() => adapter.fetchSince(getCursor(source.checkpointJson)));
      fetchedCount = batch.fetchedCount;
      const ingestedAtUtc = new Date();

      for (const item of batch.items) {
        if (await saveItem(prisma, source.id, item, ingestedAtUtc)) insertedCount += 1;
      }

      for (const snapshot of batch.fearGreedSnapshots) {
        const result = await prisma.fearGreedSnapshot.createMany({
          data: [{ ...snapshot, ingestedAtUtc }],
          skipDuplicates: true,
        });
        insertedCount += result.count;
      }

      await prisma.source.update({
        where: { id: source.id },
        data: {
          lastFetchAtUtc: new Date(),
          checkpointJson: { cursor: batch.nextCursor },
        },
      });
      await prisma.collectorRun.update({
        where: { id: run.id },
        data: {
          finishedAtUtc: new Date(),
          status: CollectorRunStatus.success,
          fetchedCount,
          insertedCount,
        },
      });
      totalInsertedCount += insertedCount;
      console.info(
        JSON.stringify({ source: adapter.code, status: "success", fetchedCount, insertedCount }),
      );
    } catch (error) {
      failedCount += 1;
      const message = error instanceof Error ? error.message : String(error);
      await prisma.collectorRun.update({
        where: { id: run.id },
        data: {
          finishedAtUtc: new Date(),
          status: CollectorRunStatus.failed,
          fetchedCount,
          insertedCount,
          errorMessage: message.slice(0, 4000),
        },
      });
      console.error(JSON.stringify({ source: adapter.code, status: "failed", error: message }));
    }
  }

  return { sourceCount: adapters.filter((adapter) => adapter.isConfigured()).length, failedCount, insertedCount: totalInsertedCount };
}
