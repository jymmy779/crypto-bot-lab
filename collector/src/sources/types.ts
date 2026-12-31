export type SourceKind = "RSS_EN" | "FEAR_GREED";

export interface NormalizedItem {
  externalId: string;
  url: string;
  title: string;
  rawText: string;
  language: string;
  publishedAtUtc: Date | null;
}

export interface NormalizedFearGreedSnapshot {
  sourceCode: "coingecko_global" | "alternative_me";
  value: number;
  classification: string | null;
  observedAtUtc: Date;
}

export interface SourceFetchBatch {
  items: NormalizedItem[];
  fearGreedSnapshots: NormalizedFearGreedSnapshot[];
  fetchedCount: number;
  nextCursor: string | null;
}

export interface SourceAdapter {
  code: string;
  name: string;
  kind: SourceKind;
  isConfigured(): boolean;
  fetchSince(cursor: string | null): Promise<SourceFetchBatch>;
}
