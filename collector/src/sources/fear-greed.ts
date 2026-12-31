import type {
  NormalizedFearGreedSnapshot,
  SourceAdapter,
  SourceFetchBatch,
} from "./types.js";

interface AlternativeMeResponse {
  data?: Array<{
    value?: string;
    value_classification?: string;
    timestamp?: string;
  }>;
}

interface CoinGeckoGlobalResponse {
  data?: {
    fear_and_greed_index?: {
      value?: number;
      sentiment?: string;
    };
    updated_at?: number;
  };
}

async function getJson<T>(url: string, headers?: HeadersInit): Promise<T> {
  const response = await fetch(url, {
    headers: { accept: "application/json", ...headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Fear & Greed request failed (${response.status}) for ${url}`);
  }
  return (await response.json()) as T;
}

function makeBatch(snapshot: NormalizedFearGreedSnapshot): SourceFetchBatch {
  return {
    items: [],
    fearGreedSnapshots: [snapshot],
    fetchedCount: 1,
    nextCursor: snapshot.observedAtUtc.toISOString(),
  };
}

function alternativeMeAdapter(): SourceAdapter {
  return {
    code: "alternative_me_fng",
    name: "Alternative.me Fear & Greed Index",
    kind: "FEAR_GREED",
    isConfigured: () => true,
    async fetchSince(_cursor: string | null): Promise<SourceFetchBatch> {
      const result = await getJson<AlternativeMeResponse>(
        "https://api.alternative.me/fng/?limit=1&format=json",
      );
      const latest = result.data?.[0];
      const value = Number(latest?.value);
      const timestamp = Number(latest?.timestamp);
      if (!Number.isInteger(value) || value < 0 || value > 100 || !Number.isFinite(timestamp)) {
        throw new Error("Alternative.me returned an invalid Fear & Greed snapshot");
      }
      return makeBatch({
        sourceCode: "alternative_me",
        value,
        classification: latest?.value_classification ?? null,
        observedAtUtc: new Date(timestamp * 1000),
      });
    },
  };
}

function coinGeckoAdapter(apiKey: string): SourceAdapter {
  return {
    code: "coingecko_global_fng",
    name: "CoinGecko Global Fear & Greed Index",
    kind: "FEAR_GREED",
    isConfigured: () => apiKey.trim().length > 0,
    async fetchSince(_cursor: string | null): Promise<SourceFetchBatch> {
      const result = await getJson<CoinGeckoGlobalResponse>(
        "https://api.coingecko.com/api/v3/global",
        { "x-cg-demo-api-key": apiKey },
      );
      const index = result.data?.fear_and_greed_index;
      const timestamp = result.data?.updated_at;
      if (
        typeof index?.value !== "number" ||
        !Number.isInteger(index.value) ||
        index.value < 0 ||
        index.value > 100 ||
        typeof timestamp !== "number"
      ) {
        throw new Error("CoinGecko returned no valid global Fear & Greed snapshot");
      }
      return makeBatch({
        sourceCode: "coingecko_global",
        value: index.value,
        classification: index.sentiment ?? null,
        observedAtUtc: new Date(timestamp * 1000),
      });
    },
  };
}

export function createFearGreedAdapters(): SourceAdapter[] {
  const adapters = [alternativeMeAdapter()];
  const apiKey = process.env.COINGECKO_DEMO_API_KEY?.trim();
  if (apiKey) adapters.push(coinGeckoAdapter(apiKey));
  return adapters;
}
