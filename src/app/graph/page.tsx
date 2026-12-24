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
                <div className="text-[10px] font-semibold text-[#1E40AF] uppercase tracking-wide">
                  IOC · {n.sublabel}
                </div>
                <div className="text-xs font-mono-code font-medium text-[#0F172A] break-all mt-0.5">
                  {n.label}
                </div>
              </div>
            ),
          },
          style: {
            width: 240,
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderLeft: "4px solid #1E40AF",
            borderRadius: "6px",
            padding: "8px 10px",
          },
        })),
        ...entNodes.map((n, idx) => ({
          id: n.id,
          position: { x: 470, y: 60 + idx * 145 },
          data: {
            label: (
              <div className="text-left">
                <div className="text-[10px] font-semibold text-[#B45309] uppercase tracking-wide">
                  {n.sublabel} {n.isDemo ? "· DEMO" : ""}
                </div>
                <div className="text-xs font-semibold text-[#0F172A] mt-0.5">
                  {n.label}
                </div>
              </div>
            ),
          },
          style: {
            width: 240,
            background: "#FFFBEB",
            border: "1px solid #FDE68A",
            borderLeft: "4px solid #D97706",
            borderRadius: "6px",
            padding: "8px 10px",
          },
        })),
      ];

      const rfEdges: Edge[] = data.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#475569" },
        style: { stroke: "#475569", strokeWidth: 1.5 },
        labelStyle: { fontSize: 11, fill: "#0F172A", fontWeight: 500 },
        labelBgStyle: { fill: "#F8FAFC", fillOpacity: 0.95 },
      }));

      setNodes(rfNodes);
      setEdges(rfEdges);
      if (data.edges.length > 0 && !selectedEdge && !selectedNode) {
        setSelectedEdge(data.edges[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [entityFilter]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            Threat Relationship Graph
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Click any node or edge to inspect source provenance and supporting evidence.
          </p>
        </div>

        <select
          aria-label="Filter by entity type"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white self-start sm:self-auto"
        >
          <option value="all">All Entity Types</option>
          <option value="campaign">Campaign</option>
          <option value="malware">Malware</option>
          <option value="threat_actor">Threat Actor</option>
          <option value="tool">Tool</option>
          <option value="infrastructure">Infrastructure</option>
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Graph Canvas */}
        <div className="xl:col-span-2 surface-card h-[540px] relative overflow-hidden">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-[#475569]">
              Loading relationship graph...
            </div>
          ) : nodes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-medium text-[#0F172A]">
                No evidenced relationships found
              </p>
              <p className="text-xs text-[#475569] mt-1">
                Open any IOC detail page to link a threat entity with source &amp; evidence.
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
              <Background color="#E2E8F0" gap={20} />
              <Controls />
            </ReactFlow>
          )}
        </div>

        {/* Provenance & Evidence Inspector */}
        <aside className="surface-card p-4 space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Provenance &amp; Evidence Inspector
            </h2>
            <p className="text-xs text-[#475569]">
              Select a node or relationship edge on the canvas.
            </p>
          </div>

          {selectedEdge ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-semibold text-[#1E40AF] uppercase">
                  {selectedEdge.relationshipType}
                </span>
                {selectedEdge.isDemo && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-medium">
                    Demo / Illustrative
                  </span>
                )}
              </div>
              <div>
                <div className="text-[#475569] font-medium">Evidence</div>
                <p className="mt-1 p-2.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] leading-relaxed">
                  {selectedEdge.evidence}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[#475569]">Source</div>
                  <div className="font-medium text-[#0F172A]">
                    {selectedEdge.sourceName}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Confidence</div>
                  <div className="font-medium tabular-nums text-[#0F172A]">
                    {selectedEdge.confidence} / 100
                  </div>
                </div>
              </div>
              <div>
                <div className="text-[#475569]">Recorded At</div>
                <div className="tabular-nums text-[#0F172A]">
                  {formatLocalTime(selectedEdge.createdAt)}
                </div>
              </div>
            </div>
          ) : selectedNode ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold uppercase text-[#475569]">
                  {selectedNode.kind === "indicator"
                    ? `IOC (${selectedNode.sublabel})`
                    : selectedNode.sublabel}
                </span>
                {selectedNode.isDemo && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-medium">
                    Demo / Illustrative
                  </span>
                )}
              </div>
              <div className="font-mono-code text-sm font-semibold text-[#0F172A] break-all">
                {selectedNode.label}
              </div>

              {selectedNode.kind === "indicator" ? (
                <>
                  <div className="flex items-center gap-2">
                    {selectedNode.severity && (
                      <SeverityBadge severity={selectedNode.severity} />
                    )}
                    {selectedNode.status && (
                      <StatusBadge status={selectedNode.status} />
                    )}
                  </div>
                  <div>
                    <span className="text-[#475569]">Source: </span>
                    <span className="font-medium text-[#0F172A]">
                      {selectedNode.sourceName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#475569]">Confidence: </span>
                    <span className="font-medium tabular-nums">
                      {selectedNode.confidence}/100
                    </span>
                  </div>
                  <Link
                    href={`/indicators/${selectedNode.recordId}`}
                    className="btn-primary inline-block px-3 py-1.5 text-xs"
                  >
                    Open IOC Detail
                  </Link>
                </>
              ) : (
                <p className="text-[#334155] leading-relaxed">
                  {selectedNode.description || "No description recorded."}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#475569]">
              Click an edge to verify its source and evidence claim.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
