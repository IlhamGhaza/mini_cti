import { PrismaClient } from "@prisma/client";
import { normalizeIoc } from "../src/lib/ioc-normalizer";

const prisma = new PrismaClient();

async function main() {
  const simSource = await prisma.intelSource.upsert({
    where: { name: "Challenge Simulation Feed" },
    update: {},
    create: {
      name: "Challenge Simulation Feed",
      kind: "demo",
      url: null,
    },
  });

  const sampleIndicators = [
    {
      type: "ipv4",
      value: "198.51.100.25",
      confidence: 85,
      severity: "high",
      status: "active",
      tags: ["synthetic", "test-net-2", "wazuh-demo"],
      notes:
        "Synthetic RFC 5737 TEST-NET-2 IPv4 for controlled Wazuh IOC correlation demo.",
    },
    {
      type: "domain",
      value: "example-threat.test",
      confidence: 65,
      severity: "medium",
      status: "active",
      tags: ["synthetic", "reserved-tld"],
      notes: "Reserved RFC 2606 .test domain for CTI ingestion & graph demo.",
    },
    {
      type: "url",
      value: "http://example-threat.test/payload/dropper.bin",
      confidence: 70,
      severity: "high",
      status: "active",
      tags: ["synthetic", "staging-url"],
      notes: "Synthetic staging URL linked to illustrative demo campaign.",
    },
    {
      type: "sha256",
      value:
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      confidence: 50,
      severity: "low",
      status: "inactive",
      tags: ["synthetic", "empty-file-hash", "inactive-test"],
      notes:
        "Well-known SHA256 of empty file; kept inactive to verify inactive IOCs do not trigger alerts.",
    },
    {
      type: "email",
      value: "alerts-sim@example-threat.test",
      confidence: 60,
      severity: "medium",
      status: "active",
      tags: ["synthetic", "phishing-sim"],
      notes: "Synthetic sender address for multi-type IOC management demo.",
    },
    {
      type: "ipv4",
      value: "192.0.2.88",
      confidence: 95,
      severity: "critical",
      status: "active",
      tags: ["synthetic", "test-net-1", "c2-sim"],
      notes:
        "Synthetic RFC 5737 TEST-NET-1 critical C2 IPv4 for severity and escalation demo.",
    },
    {
      type: "md5",
      value: "44d88612fea8a8f36de82e1278abb02f",
      confidence: 98,
      severity: "critical",
      status: "active",
      tags: ["synthetic", "eicar", "file-hash"],
      notes: "Standard EICAR antivirus test file MD5 hash (benign test signature).",
    },
    {
      type: "domain",
      value: "telemetry-probe.example",
      confidence: 45,
      severity: "informational",
      status: "under_review",
      tags: ["synthetic", "reserved-tld", "review"],
      notes:
        "Reserved RFC 2606 domain under analyst review for informational telemetry demo.",
    },
    {
      type: "ipv4",
      value: "192.0.2.199",
      confidence: 30,
      severity: "low",
      status: "expired",
      tags: ["synthetic", "test-net-1", "expired"],
      notes: "Expired RFC 5737 TEST-NET-1 IPv4 to demonstrate lifecycle status filtering.",
    },
  ];

  const createdIndicators: Record<string, string> = {};

  for (const item of sampleIndicators) {
    const norm = normalizeIoc(item.type, item.value);
    if (!norm.ok) throw new Error(norm.error);

    const rec = await prisma.indicator.upsert({
      where: {
        type_valueNormalized: {
          type: norm.type,
          valueNormalized: norm.normalized,
        },
      },
      update: {},
      create: {
        type: norm.type,
        value: norm.display,
        valueNormalized: norm.normalized,
        sourceId: simSource.id,
        confidence: item.confidence,
        severity: item.severity,
        firstSeen: new Date("2026-12-22T00:00:00Z"),
        lastSeen: new Date("2026-12-23T00:00:00Z"),
        status: item.status,
        tags: item.tags,
        notes: item.notes,
      },
    });
    createdIndicators[norm.normalized] = rec.id;
  }

  // Illustrative Threat Entities (explicitly marked isDemo: true per docs/12 §6)
  const demoCampaign = await prisma.threatEntity.upsert({
    where: {
      entityType_name: {
        entityType: "campaign",
        name: "Demo Synthetic Recon Campaign",
      },
    },
    update: {},
    create: {
      entityType: "campaign",
      name: "Demo Synthetic Recon Campaign",
      description:
        "Demo/Illustrative campaign entity created to demonstrate IOC-to-campaign relationship evidence.",
      isDemo: true,
    },
  });

  const demoMalware = await prisma.threatEntity.upsert({
    where: {
      entityType_name: {
        entityType: "malware",
        name: "SimBeacon-Demo",
      },
    },
    update: {},
    create: {
      entityType: "malware",
      name: "SimBeacon-Demo",
      description:
        "Demo/Illustrative malware family used to show C2 infrastructure graph relationships.",
      isDemo: true,
    },
  });

  const demoActor = await prisma.threatEntity.upsert({
    where: {
      entityType_name: {
        entityType: "threat_actor",
        name: "Demo-TA-01 (Illustrative)",
      },
    },
    update: {},
    create: {
      entityType: "threat_actor",
      name: "Demo-TA-01 (Illustrative)",
      description:
        "Illustrative threat actor node; attribution is strictly synthetic for challenge demonstration.",
      isDemo: true,
    },
  });

  // Relationships with mandatory provenance/evidence
  const rels = [
    {
      indicatorId: createdIndicators["198.51.100.25"],
      entityId: demoCampaign.id,
      relationshipType: "part_of",
      evidence:
        "[Demo/Illustrative] Seeded synthetic IP 198.51.100.25 linked to Demo Synthetic Recon Campaign for Wazuh correlation walkthrough.",
      confidence: 85,
    },
    {
      indicatorId: createdIndicators["198.51.100.25"],
      entityId: demoMalware.id,
      relationshipType: "communicates_with",
      evidence:
        "[Demo/Illustrative] Simulated C2 endpoint reference in Challenge Simulation Feed.",
      confidence: 80,
    },
    {
      indicatorId: createdIndicators["example-threat.test"],
      entityId: demoCampaign.id,
      relationshipType: "indicates",
      evidence:
        "[Demo/Illustrative] Reserved .test domain associated with Demo Synthetic Recon Campaign.",
      confidence: 65,
    },
    {
      indicatorId: createdIndicators["example-threat.test"],
      entityId: demoActor.id,
      relationshipType: "attributed_to",
      evidence:
        "[Demo/Illustrative] Illustrative attribution link; real SOC attribution requires corroborated telemetry.",
      confidence: 55,
    },
    {
      indicatorId:
        createdIndicators["http://example-threat.test/payload/dropper.bin"],
      entityId: demoMalware.id,
      relationshipType: "drops",
      evidence:
        "[Demo/Illustrative] Simulated payload staging URL referencing SimBeacon-Demo.",
      confidence: 70,
    },
  ];

  for (const r of rels) {
    await prisma.relationship.upsert({
      where: {
        indicatorId_entityId_relationshipType: {
          indicatorId: r.indicatorId,
          entityId: r.entityId,
          relationshipType: r.relationshipType,
        },
      },
      update: {},
      create: {
        indicatorId: r.indicatorId,
        entityId: r.entityId,
        relationshipType: r.relationshipType,
        sourceId: simSource.id,
        evidence: r.evidence,
        confidence: r.confidence,
        isDemo: true,
      },
    });
  }

  // Synthetic Wazuh Events & Correlated Incidents (idempotent seed-wazuh-demo-*)
  const seededIncidents = [
    {
      externalId: "seed-wazuh-demo-1",
      indexName: "wazuh-alerts-4.x-demo",
      eventTimestamp: new Date("2026-12-24T08:40:12Z"),
      agentId: "002",
      agentName: "win10-finance-01",
      ruleId: "100100",
      ruleLevel: 12,
      ruleDescription: "Outbound connection matched critical CTI IPv4 indicator",
      ruleGroups: ["mini_cti", "synthetic", "c2"],
      matchedField: "data.srcip",
      matchedValue: "192.0.2.88",
      indicatorType: "ipv4",
      incidentStatus: "escalated",
      severity: "critical",
      confidence: 95,
      recommendation:
        "Isolate host if corroborated by proxy/EDR logs and hand over to SOC L2.",
      dispositionReason: "Escalated due to critical IOC confidence and rule level 12.",
      analystNotes: "Synthetic demo escalation record for triage workflow walkthrough.",
      evidenceDescription:
        "Exact match on data.srcip = 192.0.2.88 against Challenge Simulation Feed (critical, 95/100).",
    },
    {
      externalId: "seed-wazuh-demo-2",
      indexName: "wazuh-alerts-4.x-demo",
      eventTimestamp: new Date("2026-12-24T09:05:33Z"),
      agentId: "001",
      agentName: "IlhamGhazali",
      ruleId: "100100",
      ruleLevel: 10,
      ruleDescription: "Mini CTI synthetic security event observed",
      ruleGroups: ["mini_cti", "synthetic"],
      matchedField: "data.srcip",
      matchedValue: "198.51.100.25",
      indicatorType: "ipv4",
      incidentStatus: "new",
      severity: "high",
      confidence: 85,
      recommendation:
        "Validate whether traffic originated from controlled test harness before escalation.",
      dispositionReason: null,
      analystNotes: null,
      evidenceDescription:
        "Exact match on data.srcip = 198.51.100.25 against Challenge Simulation Feed (high, 85/100).",
    },
    {
      externalId: "seed-wazuh-demo-3",
      indexName: "wazuh-alerts-4.x-demo",
      eventTimestamp: new Date("2026-12-24T07:22:45Z"),
      agentId: "003",
      agentName: "ubuntu-web-02",
      ruleId: "92031",
      ruleLevel: 7,
      ruleDescription: "DNS query observed for synthetic threat domain",
      ruleGroups: ["mini_cti", "synthetic", "dns"],
      matchedField: "data.domain",
      matchedValue: "example-threat.test",
      indicatorType: "domain",
      incidentStatus: "under_review",
      severity: "medium",
      confidence: 65,
      recommendation:
        "Check local DNS resolver cache and initiating process PID on ubuntu-web-02.",
      dispositionReason: null,
      analystNotes: "Checking correlated outbound requests in adjacent 10-minute window.",
      evidenceDescription:
        "Exact match on data.domain = example-threat.test against Challenge Simulation Feed (medium, 65/100).",
    },
    {
      externalId: "seed-wazuh-demo-4",
      indexName: "wazuh-alerts-4.x-demo",
      eventTimestamp: new Date("2026-12-24T06:11:09Z"),
      agentId: "004",
      agentName: "linux-bastion-01",
      ruleId: "87901",
      ruleLevel: 3,
      ruleDescription: "Informational DNS lookup matching under-review domain",
      ruleGroups: ["mini_cti", "synthetic", "informational"],
      matchedField: "data.domain",
      matchedValue: "telemetry-probe.example",
      indicatorType: "domain",
      incidentStatus: "false_positive",
      severity: "informational",
      confidence: 45,
      recommendation: "Document benign probe confirmation and mark false positive.",
      dispositionReason: "Confirmed expected RFC 2606 synthetic connectivity probe.",
      analystNotes: "No malicious payload or lateral movement observed.",
      evidenceDescription:
        "Exact match on data.domain = telemetry-probe.example against Challenge Simulation Feed (informational, 45/100).",
    },
    {
      externalId: "seed-wazuh-demo-5",
      indexName: "wazuh-alerts-4.x-demo",
      eventTimestamp: new Date("2026-12-24T05:18:54Z"),
      agentId: "003",
      agentName: "ubuntu-web-02",
      ruleId: "550",
      ruleLevel: 11,
      ruleDescription: "File integrity checksum matched EICAR test MD5 hash",
      ruleGroups: ["mini_cti", "syscheck", "synthetic"],
      matchedField: "syscheck.md5_after",
      matchedValue: "44d88612fea8a8f36de82e1278abb02f",
      indicatorType: "md5",
      incidentStatus: "closed",
      severity: "critical",
      confidence: 98,
      recommendation: "Verify test artifact cleanup and close after confirmation.",
      dispositionReason: "Benign EICAR verification file removed from staging directory.",
      analystNotes: "Closed after confirming EICAR hash originated from scheduled test.",
      evidenceDescription:
        "Exact match on syscheck.md5_after = 44d88612fea8a8f36de82e1278abb02f against Challenge Simulation Feed (critical, 98/100).",
    },
  ];

  for (const item of seededIncidents) {
    const indicatorId = createdIndicators[item.matchedValue];
    if (!indicatorId) continue;

    const extractedObservables = [
      {
        fieldPath: item.matchedField,
        rawValue: item.matchedValue,
        normalizedType: item.indicatorType,
        normalizedValue: item.matchedValue,
        valid: true,
      },
    ];

    const rawEvent = {
      "@timestamp": item.eventTimestamp.toISOString(),
      agent: { id: item.agentId, name: item.agentName },
      rule: {
        id: item.ruleId,
        level: item.ruleLevel,
        description: item.ruleDescription,
        groups: item.ruleGroups,
      },
      data:
        item.matchedField === "data.srcip"
          ? { event_type: "mini_cti_demo", srcip: item.matchedValue }
          : item.matchedField === "data.domain"
            ? { event_type: "mini_cti_demo", domain: item.matchedValue }
            : undefined,
      syscheck:
        item.matchedField === "syscheck.md5_after"
          ? { path: "/tmp/eicar.com.txt", md5_after: item.matchedValue }
          : undefined,
    };

    const event = await prisma.wazuhEvent.upsert({
      where: { externalId: item.externalId },
      update: {},
      create: {
        externalId: item.externalId,
        indexName: item.indexName,
        eventTimestamp: item.eventTimestamp,
        agentId: item.agentId,
        agentName: item.agentName,
        ruleId: item.ruleId,
        ruleLevel: item.ruleLevel,
        ruleDescription: item.ruleDescription,
        ruleGroups: item.ruleGroups,
        extractedObservables,
        rawEvent,
      },
    });

    const incident = await prisma.incident.upsert({
      where: {
        eventId_indicatorId: {
          eventId: event.id,
          indicatorId,
        },
      },
      update: {},
      create: {
        eventId: event.id,
        indicatorId,
        status: item.incidentStatus,
        severity: item.severity,
        wazuhRuleLevel: item.ruleLevel,
        confidence: item.confidence,
        matchedField: item.matchedField,
        matchedValue: item.matchedValue,
        recommendation: item.recommendation,
        dispositionReason: item.dispositionReason,
        analystNotes: item.analystNotes,
      },
    });

    const evidenceCount = await prisma.incidentEvidence.count({
      where: { incidentId: incident.id },
    });
    if (evidenceCount === 0) {
      await prisma.incidentEvidence.create({
        data: {
          incidentId: incident.id,
          evidenceType: "correlation",
          description: item.evidenceDescription,
          evidenceData: {
            matchedField: item.matchedField,
            matchedValue: item.matchedValue,
            wazuhRuleId: item.ruleId,
            wazuhRuleLevel: item.ruleLevel,
            syntheticSeed: true,
          },
        },
      });
    }
  }

  // Ensure singleton WazuhSyncState exists
  await prisma.wazuhSyncState.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      lastStatus: "idle",
      totalEventsSynced: 0,
    },
  });

  console.log(
    "Seed completed: 9 synthetic IOCs, 3 demo entities, 5 evidenced relationships, 5 Wazuh events & incidents."
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
