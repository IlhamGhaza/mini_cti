import net from "node:net";

export const IOC_TYPES = [
  "ipv4",
  "ipv6",
  "domain",
  "url",
  "md5",
  "sha1",
  "sha256",
  "email",
] as const;

export type IocType = (typeof IOC_TYPES)[number];

export const SEVERITIES = [
  "informational",
  "low",
  "medium",
  "high",
  "critical",
] as const;

export type Severity = (typeof SEVERITIES)[number];

export const IOC_STATUSES = [
  "active",
  "inactive",
  "expired",
  "under_review",
] as const;

export type IocStatus = (typeof IOC_STATUSES)[number];

export const INCIDENT_STATUSES = [
  "new",
  "under_review",
  "escalated",
  "closed",
  "false_positive",
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export type NormalizeResult =
  | { ok: true; type: IocType; normalized: string; display: string }
  | { ok: false; error: string };

const DOMAIN_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const HEX_REGEX = /^[a-f0-9]+$/;

function normalizeTypeAlias(rawType: string, rawValue: string): IocType | null {
  const t = rawType.trim().toLowerCase();
  if (t === "ip") {
    const v = rawValue.trim();
    if (net.isIPv4(v)) return "ipv4";
    if (net.isIPv6(v)) return "ipv6";
    return "ipv4";
  }
  if (t === "hash") {
    const hex = rawValue.trim().toLowerCase();
    if (hex.length === 32) return "md5";
    if (hex.length === 40) return "sha1";
    if (hex.length === 64) return "sha256";
    return "sha256";
  }
  if ((IOC_TYPES as readonly string[]).includes(t)) {
    return t as IocType;
  }
  return null;
}

/**
 * Deterministic normalization policy per docs/12-CTI-FUNDAMENTALS-AND-ANALYST-PLAYBOOK.md §4.
 */
export function normalizeIoc(rawType: string, rawValue: string): NormalizeResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: false, error: "IOC value cannot be empty." };
  }

  const resolvedType = normalizeTypeAlias(rawType, trimmed);
  if (!resolvedType) {
    return {
      ok: false,
      error: `Unsupported IOC type '${rawType}'. Supported: ${IOC_TYPES.join(", ")}.`,
    };
  }

  switch (resolvedType) {
    case "ipv4": {
      if (!net.isIPv4(trimmed)) {
        return { ok: false, error: `Invalid IPv4 address '${trimmed}'.` };
      }
      // Canonicalize octets (strip leading zeroes if any)
      const canonical = trimmed
        .split(".")
        .map((oct) => String(Number(oct)))
        .join(".");
      return { ok: true, type: "ipv4", normalized: canonical, display: canonical };
    }

    case "ipv6": {
      if (!net.isIPv6(trimmed)) {
        return { ok: false, error: `Invalid IPv6 address '${trimmed}'.` };
      }
      const lower = trimmed.toLowerCase();
      return { ok: true, type: "ipv6", normalized: lower, display: lower };
    }

    case "domain": {
      const cleaned = trimmed.toLowerCase().replace(/\.$/, "");
      if (net.isIP(cleaned) !== 0) {
        return {
          ok: false,
          error: `Value '${trimmed}' is an IP address, not a domain.`,
        };
      }
      if (!DOMAIN_REGEX.test(cleaned)) {
        return { ok: false, error: `Invalid domain name '${trimmed}'.` };
      }
      return { ok: true, type: "domain", normalized: cleaned, display: cleaned };
    }

    case "url": {
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        return { ok: false, error: `Invalid URL '${trimmed}'.` };
      }
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return {
          ok: false,
          error: `Unsupported URL scheme '${parsed.protocol}'. Only http/https allowed.`,
        };
      }
      // Lowercase scheme + hostname; preserve path & query; drop default ports (handled by URL)
      const normalized = `${parsed.protocol}//${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ""}${parsed.pathname}${parsed.search}`;
      return { ok: true, type: "url", normalized, display: trimmed };
    }

    case "md5": {
      const hex = trimmed.toLowerCase();
      if (hex.length !== 32 || !HEX_REGEX.test(hex)) {
        return {
          ok: false,
          error: `Invalid MD5 hash '${trimmed}' (must be 32 hex chars).`,
        };
      }
      return { ok: true, type: "md5", normalized: hex, display: hex };
    }

    case "sha1": {
      const hex = trimmed.toLowerCase();
      if (hex.length !== 40 || !HEX_REGEX.test(hex)) {
        return {
          ok: false,
          error: `Invalid SHA1 hash '${trimmed}' (must be 40 hex chars).`,
        };
      }
      return { ok: true, type: "sha1", normalized: hex, display: hex };
    }

    case "sha256": {
      const hex = trimmed.toLowerCase();
      if (hex.length !== 64 || !HEX_REGEX.test(hex)) {
        return {
          ok: false,
          error: `Invalid SHA256 hash '${trimmed}' (must be 64 hex chars).`,
        };
      }
      return { ok: true, type: "sha256", normalized: hex, display: hex };
    }

    case "email": {
      const parts = trimmed.split("@");
      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { ok: false, error: `Invalid email address '${trimmed}'.` };
      }
      const [localPart, rawDomain] = parts;
      const domain = rawDomain.toLowerCase().replace(/\.$/, "");
      if (!DOMAIN_REGEX.test(domain)) {
        return { ok: false, error: `Invalid email domain '${rawDomain}'.` };
      }
      // Preserve local-part case per documented policy; lowercase domain
      const normalized = `${localPart}@${domain}`;
      return { ok: true, type: "email", normalized, display: normalized };
    }
  }
}

export function isReservedDocumentationIp(ip: string): boolean {
  return (
    ip.startsWith("192.0.2.") ||
    ip.startsWith("198.51.100.") ||
    ip.startsWith("203.0.113.") ||
    ip.startsWith("10.") ||
    ip.startsWith("127.") ||
    ip.startsWith("192.168.")
  );
}
