import "dotenv/config";

import { PrismaClient } from "@prisma/client";

import { ingestSources } from "./jobs/ingest.js";
import { createFearGreedAdapters } from "./sources/fear-greed.js";
import { createRssEnAdapters } from "./sources/rss-en.js";

function readIntervalMs(args: string[]): number | null {
  const intervalArg = args.find((arg) => arg.startsWith("--interval-ms="));
  if (!intervalArg) return null;
  const intervalMs = Number(intervalArg.slice("--interval-ms=".length));
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 60_000) {
    throw new Error("--interval-ms must be an integer of at least 60000");
  }
  return intervalMs;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const adapters = [...createRssEnAdapters(), ...createFearGreedAdapters()].filter((adapter) =>
    adapter.isConfigured(),
  );
  const intervalMs = readIntervalMs(process.argv.slice(2));

  try {
    await prisma.$connect();
    do {
      const summary = await ingestSources(prisma, adapters);
      console.info(JSON.stringify({ event: "ingest_complete", ...summary }));
      if (intervalMs === null) {
        if (summary.failedCount > 0) process.exitCode = 1;
        break;
      }
      await sleep(intervalMs);
    } while (true);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
});
