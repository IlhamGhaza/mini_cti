import https from "node:https";
import http from "node:http";

export interface WazuhIndexerHit {
  _index: string;
  _id: string;
  _source: Record<string, unknown>;
}

export interface WazuhConfig {
  url: string;
  username: string;
  password: string;
  indexPattern: string;
  rejectUnauthorized: boolean;
}

export function getWazuhConfig(): WazuhConfig | null {
  const url = process.env.WAZUH_INDEXER_URL?.trim();
  const username = process.env.WAZUH_INDEXER_USERNAME?.trim();
  const password = process.env.WAZUH_INDEXER_PASSWORD?.trim();
  const indexPattern =
    process.env.WAZUH_ALERT_INDEX_PATTERN?.trim() || "wazuh-alerts-4.x-*";
  const rejectUnauthorized =
    process.env.WAZUH_TLS_REJECT_UNAUTHORIZED?.trim() !== "false";

  if (!url || !username || !password) {
    return null;
  }

  return {
    url: url.replace(/\/+$/, ""),
    username,
    password,
    indexPattern,
    rejectUnauthorized,
  };
}

function requestJson<T>(
  urlStr: string,
  method: "GET" | "POST",
  authHeader: string,
  rejectUnauthorized: boolean,
  body?: unknown,
  timeoutMs = 10000
): Promise<{ statusCode: number; data: T }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const isHttps = parsed.protocol === "https:";
    const payload = body !== undefined ? JSON.stringify(body) : undefined;

    const req = (isHttps ? https : http).request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method,
        timeout: timeoutMs,
        rejectUnauthorized: isHttps ? rejectUnauthorized : undefined,
        headers: {
          Authorization: authHeader,
          Accept: "application/json",
          ...(payload
            ? {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          try {
            const data = raw ? (JSON.parse(raw) as T) : ({} as T);
            resolve({ statusCode: res.statusCode ?? 0, data });
          } catch {
            reject(
              new Error(
                `Wazuh Indexer returned non-JSON response (HTTP ${res.statusCode}).`
              )
            );
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Wazuh Indexer request timed out."));
    });
    req.on("error", (err) => {
      reject(new Error(`Wazuh Indexer connection error: ${err.message}`));
    });

    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

export async function fetchWazuhAlerts(options: {
  sinceIso?: string;
  size?: number;
  ruleId?: string;
}): Promise<{
  hits: WazuhIndexerHit[];
  total: number;
  indexPattern: string;
}> {
  const cfg = getWazuhConfig();
  if (!cfg) {
    throw new Error(
      "Wazuh Indexer is not configured. Set WAZUH_INDEXER_URL, WAZUH_INDEXER_USERNAME, and WAZUH_INDEXER_PASSWORD in .env."
    );
  }

  const size = Math.min(Math.max(options.size ?? 100, 1), 500);
  const authHeader = `Basic ${Buffer.from(`${cfg.username}:${cfg.password}`).toString("base64")}`;

  const filters: Record<string, unknown>[] = [];
  if (options.sinceIso) {
    filters.push({
      range: {
        "@timestamp": {
          gte: options.sinceIso,
        },
      },
    });
  }
  if (options.ruleId) {
    filters.push({
      term: {
        "rule.id": options.ruleId,
      },
    });
  }

  const queryBody = {
    size,
    sort: [{ "@timestamp": { order: "desc" } }],
    query:
      filters.length > 0
        ? { bool: { filter: filters } }
        : { match_all: {} },
  };

  const searchUrl = `${cfg.url}/${encodeURIComponent(cfg.indexPattern)}/_search`;
  const { statusCode, data } = await requestJson<{
    hits?: {
      total?: { value?: number } | number;
      hits?: WazuhIndexerHit[];
    };
    error?: { reason?: string };
  }>(searchUrl, "POST", authHeader, cfg.rejectUnauthorized, queryBody);

  if (statusCode === 401 || statusCode === 403) {
    throw new Error(
      `Wazuh Indexer authentication/authorization failed (HTTP ${statusCode}). Check server credentials and role permissions.`
    );
  }
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error(
      `Wazuh Indexer query failed (HTTP ${statusCode}): ${data?.error?.reason ?? "Unknown upstream error"}`
    );
  }

  const hits = data?.hits?.hits ?? [];
  const totalObj = data?.hits?.total;
  const total =
    typeof totalObj === "number" ? totalObj : totalObj?.value ?? hits.length;

  return { hits, total, indexPattern: cfg.indexPattern };
}

export async function checkWazuhHealth(): Promise<{
  configured: boolean;
  reachable: boolean;
  clusterName?: string;
  status?: string;
  indexPattern?: string;
  error?: string;
}> {
  const cfg = getWazuhConfig();
  if (!cfg) {
    return {
      configured: false,
      reachable: false,
      error: "Wazuh Indexer environment variables are not configured.",
    };
  }

  const authHeader = `Basic ${Buffer.from(`${cfg.username}:${cfg.password}`).toString("base64")}`;
  try {
    const { statusCode, data } = await requestJson<{
      cluster_name?: string;
      status?: string;
    }>(`${cfg.url}/_cluster/health`, "GET", authHeader, cfg.rejectUnauthorized, undefined, 5000);

    if (statusCode >= 200 && statusCode < 300) {
      return {
        configured: true,
        reachable: true,
        clusterName: data.cluster_name,
        status: data.status,
        indexPattern: cfg.indexPattern,
      };
    }
    return {
      configured: true,
      reachable: false,
      indexPattern: cfg.indexPattern,
      error: `Indexer returned HTTP ${statusCode}`,
    };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      indexPattern: cfg.indexPattern,
      error: err instanceof Error ? err.message : "Unable to reach Indexer",
    };
  }
}
