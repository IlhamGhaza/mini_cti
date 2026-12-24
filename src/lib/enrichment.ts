import { prisma } from "@/lib/db";
import { isReservedDocumentationIp } from "@/lib/ioc-normalizer";

export interface EnrichmentOutcome {
  provider: string;
  status: "success" | "not_queried" | "unavailable" | "rate_limited" | "error";
  result: Record<string, unknown>;
}

/**
 * Honest enrichment runner per docs/12-CTI-FUNDAMENTALS-AND-ANALYST-PLAYBOOK.md §7.
 * Never fabricates reputation, ASN, or geolocation.
 */
export async function runEnrichmentForIndicator(indicatorId: string) {
  const indicator = await prisma.indicator.findUnique({
    where: { id: indicatorId },
    include: { source: true },
  });

  if (!indicator) {
    throw new Error("Indicator not found");
  }

  const outcomes: EnrichmentOutcome[] = [];

  // 1. Local deterministic RFC / scope check (honest local context, NOT external reputation)
  if (indicator.type === "ipv4" || indicator.type === "ipv6") {
    const reserved =
      indicator.type === "ipv4" &&
      isReservedDocumentationIp(indicator.valueNormalized);
    outcomes.push({
      provider: "Local Scope Classifier (RFC 5737 / RFC 1918)",
      status: "success",
      result: {
        addressScope: reserved
          ? "Reserved / Documentation / Private Range"
          : "Public Routable Space",
        reputation: null,
        asn: null,
        geolocation: null,
        threatCategory: reserved ? "Synthetic / Non-routable" : null,
        note: reserved
          ? "RFC 5737 documentation or RFC 1918 private address. External reputation lookup is not applicable."
          : "Public IP address; external provider required for reputation, ASN, and geolocation.",
      },
    });
  } else if (
    indicator.type === "domain" &&
    (indicator.valueNormalized.endsWith(".test") ||
      indicator.valueNormalized.endsWith(".example") ||
      indicator.valueNormalized.endsWith(".invalid"))
  ) {
    outcomes.push({
      provider: "Local Scope Classifier (RFC 2606)",
      status: "success",
      result: {
        domainScope: "Reserved Documentation TLD (RFC 2606)",
        reputation: null,
        threatCategory: "Synthetic / Reserved Test Domain",
        note: "Reserved test domain. Do not resolve or treat as live threat infrastructure.",
      },
    });
  }

  // 2. Public IP Geolocation & ASN (ip-api.com — free, no API key required; public IPs only)
  if (indicator.type === "ipv4" || indicator.type === "ipv6") {
    const reserved =
      indicator.type === "ipv4" &&
      isReservedDocumentationIp(indicator.valueNormalized);

    if (reserved) {
      outcomes.push({
        provider: "ip-api.com (GeoIP / ASN)",
        status: "not_queried",
        result: {
          reason:
            "Skipped external GeoIP/ASN lookup because address is in a reserved/documentation range (RFC 5737/1918).",
          geolocation: null,
          asn: null,
        },
      });
    } else {
      try {
        const res = await fetch(
          `http://ip-api.com/json/${encodeURIComponent(indicator.valueNormalized)}?fields=status,message,country,countryCode,regionName,city,isp,org,as,hosting,proxy`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (!res.ok) {
          outcomes.push({
            provider: "ip-api.com (GeoIP / ASN)",
            status: "error",
            result: { reason: `ip-api.com returned HTTP ${res.status}.` },
          });
        } else {
          const d = (await res.json()) as {
            status?: string;
            message?: string;
            country?: string;
            countryCode?: string;
            regionName?: string;
            city?: string;
            isp?: string;
            org?: string;
            as?: string;
            hosting?: boolean;
            proxy?: boolean;
          };
          if (d.status !== "success") {
            outcomes.push({
              provider: "ip-api.com (GeoIP / ASN)",
              status: "error",
              result: { reason: d.message ?? "GeoIP lookup failed." },
            });
          } else {
            const loc = [d.city, d.regionName, d.country]
              .filter(Boolean)
              .join(", ");
            outcomes.push({
              provider: "ip-api.com (GeoIP / ASN)",
              status: "success",
              result: {
                geolocation: loc || d.countryCode || null,
                asn: d.as || null,
                isp: d.isp || d.org || null,
                networkFlags: [
                  d.hosting ? "Hosting/Datacenter" : null,
                  d.proxy ? "Proxy/VPN" : null,
                ]
                  .filter(Boolean)
                  .join(", ") || "None flagged",
                reputation: null,
                note: "Live public IP GeoIP/ASN context. Does not provide maliciousness verdict.",
              },
            });
          }
        }
      } catch (err) {
        outcomes.push({
          provider: "ip-api.com (GeoIP / ASN)",
          status: "error",
          result: {
            reason:
              err instanceof Error
                ? `GeoIP/ASN lookup failed: ${err.message}`
                : "GeoIP/ASN lookup failed.",
          },
        });
      }
    }
  }

  // 3. AbuseIPDB (optional, only if API key configured and public IP)
  if (indicator.type === "ipv4" || indicator.type === "ipv6") {
    const abuseKey = process.env.ABUSEIPDB_API_KEY?.trim();
    const reserved =
      indicator.type === "ipv4" &&
      isReservedDocumentationIp(indicator.valueNormalized);

    if (!abuseKey) {
      outcomes.push({
        provider: "AbuseIPDB",
        status: "unavailable",
        result: {
          reason:
            "ABUSEIPDB_API_KEY is not configured in server environment. No external reputation data was fabricated.",
          reputation: null,
          asn: null,
          geolocation: null,
          threatCategory: null,
        },
      });
    } else if (reserved) {
      outcomes.push({
        provider: "AbuseIPDB",
        status: "not_queried",
        result: {
          reason:
            "Skipped external query because address is in a reserved/documentation range (RFC 5737/1918).",
        },
      });
    } else {
      try {
        const res = await fetch(
          `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(indicator.valueNormalized)}&maxAgeInDays=90`,
          {
            headers: {
              Key: abuseKey,
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(8000),
          }
        );

        if (res.status === 429) {
          outcomes.push({
            provider: "AbuseIPDB",
            status: "rate_limited",
            result: { reason: "AbuseIPDB API rate limit reached (HTTP 429)." },
          });
        } else if (!res.ok) {
          outcomes.push({
            provider: "AbuseIPDB",
            status: "error",
            result: { reason: `AbuseIPDB returned HTTP ${res.status}.` },
          });
        } else {
          const json = (await res.json()) as {
            data?: {
              abuseConfidenceScore?: number;
              countryCode?: string;
              isp?: string;
              domain?: string;
              totalReports?: number;
              usageType?: string;
            };
          };
          const d = json.data ?? {};
          outcomes.push({
            provider: "AbuseIPDB",
            status: "success",
            result: {
              reputation:
                typeof d.abuseConfidenceScore === "number"
                  ? `Abuse Confidence ${d.abuseConfidenceScore}% (${d.totalReports ?? 0} reports)`
                  : null,
              geolocation: d.countryCode ?? null,
              asn: d.isp ?? null,
              threatCategory: d.usageType ?? null,
              rawSummary: d,
            },
          });
        }
      } catch (err) {
        outcomes.push({
          provider: "AbuseIPDB",
          status: "error",
          result: {
            reason:
              err instanceof Error
                ? `Upstream lookup failed: ${err.message}`
                : "Upstream lookup failed.",
          },
        });
      }
    }
  }

  // 3. VirusTotal (optional, only if API key configured)
  const vtKey = process.env.VIRUSTOTAL_API_KEY?.trim();
  if (!vtKey) {
    outcomes.push({
      provider: "VirusTotal",
      status: "unavailable",
      result: {
        reason:
          "VIRUSTOTAL_API_KEY is not configured in server environment. No external verdict was fabricated.",
        reputation: null,
        threatCategory: null,
      },
    });
  } else {
    let vtPath: string | null = null;
    if (indicator.type === "ipv4" || indicator.type === "ipv6") {
      if (
        !(
          indicator.type === "ipv4" &&
          isReservedDocumentationIp(indicator.valueNormalized)
        )
      ) {
        vtPath = `ip_addresses/${encodeURIComponent(indicator.valueNormalized)}`;
      }
    } else if (indicator.type === "domain") {
      vtPath = `domains/${encodeURIComponent(indicator.valueNormalized)}`;
    } else if (
      indicator.type === "md5" ||
      indicator.type === "sha1" ||
      indicator.type === "sha256"
    ) {
      vtPath = `files/${encodeURIComponent(indicator.valueNormalized)}`;
    }

    if (!vtPath) {
      outcomes.push({
        provider: "VirusTotal",
        status: "not_queried",
        result: {
          reason: `VirusTotal lookup skipped for indicator type '${indicator.type}' or reserved address.`,
        },
      });
    } else {
      try {
        const res = await fetch(
          `https://www.virustotal.com/api/v3/${vtPath}`,
          {
            headers: { "x-apikey": vtKey },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (res.status === 429) {
          outcomes.push({
            provider: "VirusTotal",
            status: "rate_limited",
            result: { reason: "VirusTotal API rate limit reached (HTTP 429)." },
          });
        } else if (!res.ok) {
          outcomes.push({
            provider: "VirusTotal",
            status: "error",
            result: { reason: `VirusTotal returned HTTP ${res.status}.` },
          });
        } else {
          const json = (await res.json()) as {
            data?: {
              attributes?: {
                last_analysis_stats?: Record<string, number>;
                as_owner?: string;
                asn?: number;
                country?: string;
                reputation?: number;
              };
            };
          };
          const attr = json.data?.attributes ?? {};
          const stats = attr.last_analysis_stats;
          outcomes.push({
            provider: "VirusTotal",
            status: "success",
            result: {
              reputation: stats
                ? `${stats.malicious ?? 0} malicious / ${stats.suspicious ?? 0} suspicious / ${stats.harmless ?? 0} harmless`
                : null,
              asn: attr.asn ? `AS${attr.asn} (${attr.as_owner ?? "Unknown"})` : null,
              geolocation: attr.country ?? null,
              threatCategory:
                stats && (stats.malicious ?? 0) > 0 ? "Flagged by AV engines" : "Unflagged",
              rawSummary: { last_analysis_stats: stats, reputation: attr.reputation },
            },
          });
        }
      } catch (err) {
        outcomes.push({
          provider: "VirusTotal",
          status: "error",
          result: {
            reason:
              err instanceof Error
                ? `Upstream lookup failed: ${err.message}`
                : "Upstream lookup failed.",
          },
        });
      }
    }
  }

  const saved = [];
  for (const o of outcomes) {
    const rec = await prisma.enrichmentResult.create({
      data: {
        indicatorId: indicator.id,
        provider: o.provider,
        status: o.status,
        result: o.result as object,
      },
    });
    saved.push(rec);
  }

  return saved;
}
