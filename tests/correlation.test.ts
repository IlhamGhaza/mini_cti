import { describe, expect, it, afterAll } from "vitest";
import { normalizeIoc } from "@/lib/ioc-normalizer";
import {
  extractObservablesFromEvent,
  processAndCorrelateWazuhHit,
} from "@/lib/correlator";
import { prisma } from "@/lib/db";

const TEST_PREFIX = "vitest-wazuh-doc-";

describe("IOC Normalization (docs/12 §4)", () => {
  it("normalizes IPv4, domain, URL, hashes, and email deterministically", () => {
    expect(normalizeIoc("ipv4", " 198.51.100.25 ")).toMatchObject({
      ok: true,
      type: "ipv4",
      normalized: "198.51.100.25",
    });
    expect(normalizeIoc("domain", "EXAMPLE-THREAT.TEST.")).toMatchObject({
      ok: true,
      type: "domain",
      normalized: "example-threat.test",
    });
    expect(
      normalizeIoc("url", "HTTPS://Example-Threat.TEST:443/Path?A=1")
    ).toMatchObject({
      ok: true,
      type: "url",
      normalized: "https://example-threat.test/Path?A=1",
    });
    expect(
      normalizeIoc(
        "sha256",
        "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855"
      )
    ).toMatchObject({
      ok: true,
      type: "sha256",
      normalized:
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    });
    expect(normalizeIoc("email", "Alice@EXAMPLE.TEST")).toMatchObject({
      ok: true,
      type: "email",
      normalized: "Alice@example.test",
    });
  });

  it("rejects malformed values and type mismatches", () => {
    expect(normalizeIoc("ipv4", "999.1.1.1").ok).toBe(false);
    expect(normalizeIoc("domain", "198.51.100.25").ok).toBe(false);
    expect(normalizeIoc("md5", "not-hex").ok).toBe(false);
    expect(normalizeIoc("sha256", "abc123").ok).toBe(false);
  });
});

describe("Observable Extraction & Correlation (docs/13 §8)", () => {
  afterAll(async () => {
    // Clean up only synthetic vitest records
    await prisma.wazuhEvent.deleteMany({
      where: { externalId: { startsWith: TEST_PREFIX } },
    });
    await prisma.$disconnect();
  });

  it("extracts only mapped structured fields and handles missing/invalid values safely", () => {
    const obs = extractObservablesFromEvent({
      data: {
        srcip: "198.51.100.25",
        dstip: "not-an-ip",
        domain: "198.51.100.25", // type mismatch: IP inside domain field
      },
      full_log: "arbitrary text 198.51.100.25 should never be scanned",
    });

    const validSrc = obs.find((o) => o.fieldPath === "data.srcip");
    const invalidDst = obs.find((o) => o.fieldPath === "data.dstip");
    const mismatchDomain = obs.find((o) => o.fieldPath === "data.domain");

    expect(validSrc?.valid).toBe(true);
    expect(validSrc?.normalizedValue).toBe("198.51.100.25");
    expect(invalidDst?.valid).toBe(false);
    expect(mismatchDomain?.valid).toBe(false);
  });

  it("Positive IP match creates one incident; duplicate sync does not duplicate", async () => {
    const docId = `${TEST_PREFIX}pos-1`;
    const hit = {
      _index: "wazuh-alerts-4.x-test",
      _id: docId,
      _source: {
        "@timestamp": "2026-12-23T10:00:00.000Z",
        agent: { id: "001", name: "IlhamGhazali" },
        rule: {
          id: "100100",
          level: 8,
          description: "Mini CTI synthetic security event observed",
          groups: ["mini_cti", "synthetic"],
        },
        data: {
          event_type: "mini_cti_demo",
          srcip: "198.51.100.25",
        },
      },
    };

    const first = await processAndCorrelateWazuhHit(hit);
    expect(first.isNewEvent).toBe(true);
    expect(first.matchesFound).toBe(1);
    expect(first.incidentsCreated).toBe(1);

    // Duplicate sync of the exact same Wazuh document ID
    const second = await processAndCorrelateWazuhHit(hit);
    expect(second.isNewEvent).toBe(false);
    expect(second.incidentsCreated).toBe(0);
    expect(second.incidentsReused).toBe(1);
  });

  it("Negative IP match stores event and creates zero incidents", async () => {
    const docId = `${TEST_PREFIX}neg-1`;
    const res = await processAndCorrelateWazuhHit({
      _index: "wazuh-alerts-4.x-test",
      _id: docId,
      _source: {
        "@timestamp": "2026-12-23T10:01:00.000Z",
        agent: { id: "001", name: "IlhamGhazali" },
        rule: { id: "100100", level: 8, description: "Negative test" },
        data: {
          event_type: "mini_cti_demo",
          srcip: "192.0.2.99",
        },
      },
    });

    expect(res.isNewEvent).toBe(true);
    expect(res.matchesFound).toBe(0);
    expect(res.incidentsCreated).toBe(0);
  });

  it("Inactive IOC does not trigger a potential incident", async () => {
    const docId = `${TEST_PREFIX}inactive-1`;
    const res = await processAndCorrelateWazuhHit({
      _index: "wazuh-alerts-4.x-test",
      _id: docId,
      _source: {
        "@timestamp": "2026-12-23T10:02:00.000Z",
        agent: { id: "001", name: "IlhamGhazali" },
        rule: { id: "100100", level: 8, description: "Inactive hash test" },
        data: {
          sha256:
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        },
      },
    });

    expect(res.isNewEvent).toBe(true);
    expect(res.matchesFound).toBe(0);
    expect(res.incidentsCreated).toBe(0);
  });
});
