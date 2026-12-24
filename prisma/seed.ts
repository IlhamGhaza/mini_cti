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

  console.log("Seed completed: 5 synthetic IOCs, 3 demo entities, 5 evidenced relationships.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
