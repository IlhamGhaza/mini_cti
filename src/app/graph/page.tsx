"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { SeverityBadge, StatusBadge, formatLocalTime } from "@/components/Badges";

interface GraphNodeData {
  id: string;
  kind: "indicator" | "entity";
  recordId: string;
  label: string;
  sublabel: string;
  severity?: string;
  confidence?: number;
  status?: string;
  sourceName?: string;
  entityType?: string;
  description?: string | null;
  isDemo?: boolean;
}

interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  label: string;
  relationshipType: string;
  sourceName: string;
  evidence: string;
  confidence: number;
  isDemo: boolean;
  createdAt: string;
}

export default function RelationshipGraphPage() {
  const [entityFilter, setEntityFilter] = useState("all");
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [rawNodes, setRawNodes] = useState<GraphNodeData[]>([]);
  const [rawEdges, setRawEdges] = useState<GraphEdgeData[]>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdgeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const checkTheme = () => {
      setIsDark(document.documentElement.dataset.theme === "dark");
    };
    checkTheme();
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (entityFilter !== "all") params.set("entityType", entityFilter);
      const res = await fetch(`/api/graph?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        nodes: GraphNodeData[];
        edges: GraphEdgeData[];
      };

      setRawNodes(data.nodes);
      setRawEdges(data.edges);

      const iocNodes = data.nodes.filter((n) => n.kind === "indicator");
      const entNodes = data.nodes.filter((n) => n.kind === "entity");

      const rfNodes: Node[] = [
        ...iocNodes.map((n, idx) => ({
          id: n.id,
          position: { x: 40, y: 40 + idx * 125 },
          data: {
            label: (
              <div className="text-left">
                <div
                  className="text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--accent)" }}
                >
                  IOC ({n.sublabel})
                </div>
                <div
                  className="text-[12px] font-mono-code font-medium break-all mt-0.5"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {n.label}
                </div>
              </div>
            ),
          },
          style: {
            width: 240,
            background: "var(--bg-surface)",
            border: "1px solid var(--border-strong)",
            borderLeft: "3px solid var(--accent)",
            borderRadius: "3px",
            padding: "8px 10px",
          },
        })),
        ...entNodes.map((n, idx) => ({
          id: n.id,
          position: { x: 470, y: 60 + idx * 145 },
          data: {
            label: (
              <div className="text-left">
                <div
                  className="text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--entity-accent)" }}
                >
                  {n.sublabel} {n.isDemo ? "(Demo)" : ""}
                </div>
                <div
                  className="text-[12px] font-semibold mt-0.5"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {n.label}
                </div>
              </div>
            ),
          },
          style: {
            width: 240,
            background: "var(--entity-tint)",
            border: "1px solid var(--entity-border)",
            borderLeft: "3px solid var(--entity-accent)",
            borderRadius: "3px",
            padding: "8px 10px",
          },
        })),
      ];

      const strokeColor = isDark ? "#989FA9" : "#52525B";
      const labelFill = isDark ? "#F2F3F5" : "#18181B";
      const labelBg = isDark ? "#1A1C1F" : "#FCFBF9";

      const rfEdges: Edge[] = data.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor },
        style: { stroke: strokeColor, strokeWidth: 1.5 },
        labelStyle: { fontSize: 11, fill: labelFill, fontWeight: 500 },
        labelBgStyle: { fill: labelBg, fillOpacity: 0.95 },
      }));

      setNodes(rfNodes);
      setEdges(rfEdges);
      if (data.edges.length > 0 && !selectedEdge && !selectedNode) {
        setSelectedEdge(data.edges[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [entityFilter, isDark]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] leading-tight text-[var(--ink-primary)]">
            Threat Relationship Graph
          </h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-1">
            Click any node or edge to inspect source provenance and supporting evidence.
          </p>
        </div>

        <select
          aria-label="Filter by entity type"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="field-input h-9 px-3 text-[13px] self-start sm:self-auto"
        >
          <option value="all">All entity types</option>
          <option value="campaign">Campaign</option>
          <option value="malware">Malware</option>
          <option value="threat_actor">Threat actor</option>
          <option value="tool">Tool</option>
          <option value="infrastructure">Infrastructure</option>
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Graph Canvas */}
        <div className="xl:col-span-2 surface-card h-[540px] relative overflow-hidden">
          {loading ? (
            <div className="h-full flex items-center justify-center text-[13px] text-[var(--ink-muted)]">
              Loading relationship graph...
            </div>
          ) : nodes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6">
              <p className="text-[13px] font-medium text-[var(--ink-primary)]">
                No evidenced relationships found
              </p>
              <p className="text-[12px] text-[var(--ink-muted)] mt-1">
                Open any IOC detail page to link a threat entity with source and evidence.
              </p>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              nodesDraggable={true}
              panOnDrag={true}
              fitView
              onNodeClick={(_evt, node) => {
                setSelectedEdge(null);
                setSelectedNode(
                  rawNodes.find((n) => n.id === node.id) ?? null
                );
              }}
              onEdgeClick={(_evt, edge) => {
                setSelectedNode(null);
                setSelectedEdge(
                  rawEdges.find((e) => e.id === edge.id) ?? null
                );
              }}
            >
              <Background color={isDark ? "#2D3035" : "#CFCBC2"} gap={20} />
              <Controls />
            </ReactFlow>
          )}
        </div>

        {/* Provenance & Evidence Inspector */}
        <aside className="space-y-4">
          <div className="swiss-section-head">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Provenance inspector
            </h2>
          </div>

          {selectedEdge ? (
            <div className="space-y-3 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-semibold text-[var(--accent)] uppercase">
                  {selectedEdge.relationshipType}
                </span>
                {selectedEdge.isDemo && (
                  <span className="banner-warn px-2 py-0.5 text-[11px] font-medium">
                    Demo
                  </span>
                )}
              </div>
              <div>
                <div className="text-[var(--ink-muted)] font-medium">Evidence</div>
                <p className="mt-1 p-3 rounded-[3px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-primary)] leading-relaxed">
                  {selectedEdge.evidence}
                </p>
              </div>
              <dl className="divide-y divide-[var(--border-hairline)]">
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Source</dt>
                  <dd className="font-medium text-[var(--ink-primary)]">
                    {selectedEdge.sourceName}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Confidence</dt>
                  <dd className="font-medium tabular-nums text-[var(--ink-primary)]">
                    {selectedEdge.confidence} / 100
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Recorded at</dt>
                  <dd className="tabular-nums text-[var(--ink-primary)]">
                    {formatLocalTime(selectedEdge.createdAt)}
                  </dd>
                </div>
              </dl>
            </div>
          ) : selectedNode ? (
            <div className="space-y-3 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-semibold uppercase text-[var(--ink-muted)]">
                  {selectedNode.kind === "indicator"
                    ? `IOC (${selectedNode.sublabel})`
                    : selectedNode.sublabel}
                </span>
                {selectedNode.isDemo && (
                  <span className="banner-warn px-2 py-0.5 text-[11px] font-medium">
                    Demo
                  </span>
                )}
              </div>
              <div className="font-mono-code text-[14px] font-semibold text-[var(--ink-primary)] break-all">
                {selectedNode.label}
              </div>

              {selectedNode.kind === "indicator" ? (
                <>
                  <div className="flex items-center gap-4">
                    {selectedNode.severity && (
                      <SeverityBadge severity={selectedNode.severity} />
                    )}
                    {selectedNode.status && (
                      <StatusBadge status={selectedNode.status} />
                    )}
                  </div>
                  <dl className="divide-y divide-[var(--border-hairline)]">
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[var(--ink-muted)]">Source</dt>
                      <dd className="font-medium text-[var(--ink-primary)]">
                        {selectedNode.sourceName}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[var(--ink-muted)]">Confidence</dt>
                      <dd className="font-medium tabular-nums text-[var(--ink-primary)]">
                        {selectedNode.confidence}/100
                      </dd>
                    </div>
                  </dl>
                  <Link
                    href={`/indicators/${selectedNode.recordId}`}
                    className="btn-primary inline-flex items-center h-8 px-3 text-[12px]"
                  >
                    Open IOC detail
                  </Link>
                </>
              ) : (
                <p className="text-[var(--ink-secondary)] leading-relaxed">
                  {selectedNode.description || "No description recorded."}
                </p>
              )}
            </div>
          ) : (
            <p className="text-[12px] text-[var(--ink-muted)]">
              Click an edge to verify its source and evidence claim.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
