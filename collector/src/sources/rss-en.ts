import Parser from "rss-parser";

import type { NormalizedItem, SourceAdapter, SourceFetchBatch } from "./types.js";

interface FeedConfig {
  code: string;
  name: string;
  url: string;
}

const FEEDS: FeedConfig[] = [
  { code: "cointelegraph_rss", name: "Cointelegraph English RSS", url: "https://cointelegraph.com/rss" },
  { code: "decrypt_rss", name: "Decrypt English RSS", url: "https://decrypt.co/feed" },
];

const parser = new Parser();

async function fetchXml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "user-agent": "crypto-bot-lab-collector/0.1 (+RSS reader)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`RSS request failed (${response.status}) for ${url}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("xml")) {
    throw new Error(`RSS response was not XML for ${url}: ${contentType}`);
  }
  return response.text();
}

function parsePublishedAt(value: string | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toNormalizedItem(item: Parser.Item): NormalizedItem | null {
  const url = item.link?.trim();
  if (!url) return null;

  const title = item.title?.trim() || url;
  const rawText = item.content?.trim() || item.contentSnippet?.trim() || item.summary?.trim() || title;
  return {
    externalId: item.guid?.trim() || url,
    url,
    title,
    rawText,
    language: "en",
    publishedAtUtc: parsePublishedAt(item.isoDate ?? item.pubDate),
  };
}

function createFeedAdapter(feed: FeedConfig): SourceAdapter {
  return {
    code: feed.code,
    name: feed.name,
    kind: "RSS_EN",
    isConfigured: () => true,
    async fetchSince(cursor: string | null): Promise<SourceFetchBatch> {
      const xml = await fetchXml(feed.url);
      const parsed = await parser.parseString(xml);
      const items = (parsed.items ?? [])
        .map(toNormalizedItem)
        .filter((item): item is NormalizedItem => item !== null);

      const newestPublishedAt = items.reduce<Date | null>((newest, item) => {
        if (!item.publishedAtUtc) return newest;
        if (!newest || item.publishedAtUtc > newest) return item.publishedAtUtc;
        return newest;
      }, null);

      return {
        items,
        fearGreedSnapshots: [],
        fetchedCount: items.length,
        nextCursor: newestPublishedAt?.toISOString() ?? cursor,
      };
    },
  };
}

export function createRssEnAdapters(): SourceAdapter[] {
  return FEEDS.map(createFeedAdapter);
}
