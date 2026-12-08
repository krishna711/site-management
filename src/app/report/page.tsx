"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { wrapJsonLdIfNeeded } from "@/lib/format-schema";

interface TaskRow {
  id: number;
  projectId: number;
  projectName: string | null;
  pageId: number;
  pageUrl: string | null;
  pillar: "SEO" | "AEO" | "GEO";
  priority: "high" | "medium" | "low";
  status: string;
  title: string;
  issueDetail: string;
  currentValue: string | null;
  suggestedValue: string;
  verificationRuleJson: { type: string; expected?: string };
  impactScore: number;
}

const PRIORITY_BADGE: Record<string, string> = {
  high: "bg-red-100 text-red-800 border-red-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

const PILLAR_BADGE: Record<string, string> = {
  SEO: "bg-blue-100 text-blue-800",
  AEO: "bg-purple-100 text-purple-800",
  GEO: "bg-emerald-100 text-emerald-800",
};

function ReportContent() {
  const searchParams = useSearchParams();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);

  const projectId = searchParams.get("projectId") || "all";
  const pillar = searchParams.get("pillar") || "all";
  const priority = searchParams.get("priority") || "all";
  const status = searchParams.get("status") || "all";

  useEffect(() => {
    async function load() {
      setLoading(true);
      const params = new URLSearchParams();
      if (projectId !== "all") params.set("projectId", projectId);
      if (pillar !== "all") params.set("pillar", pillar);
      if (priority !== "all") params.set("priority", priority);
      if (status !== "all") params.set("status", status);

      const res = await fetch(`/api/tasks?${params.toString()}`);
      const json = await res.json();
      setTasks(json.tasks ?? []);
      setLoading(false);
    }
    load();
  }, [projectId, pillar, priority, status]);

  const summary = useMemo(() => {
    return {
      total: tasks.length,
      high: tasks.filter((t) => t.priority === "high").length,
      medium: tasks.filter((t) => t.priority === "medium").length,
      low: tasks.filter((t) => t.priority === "low").length,
      siteNames: Array.from(
        new Set(tasks.map((t) => t.projectName).filter(Boolean))
      ),
    };
  }, [tasks]);

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      {/* Toolbar (hidden in PDF) */}
      <div className="no-print mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">
            Choose &ldquo;Save as PDF&rdquo; in the print dialog
          </span>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Save / Print PDF
          </button>
        </div>
      </div>

      {/* Report Header */}
      <header className="mb-6 border-b border-slate-300 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              SEO · AEO · GEO Implementation Report
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {summary.siteNames.length > 0
                ? `Sites: ${summary.siteNames.join(", ")}`
                : "Actionable Implementation Checklist"}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>Generated: {new Date().toLocaleDateString()}</p>
            <p className="mt-0.5">
              Filters: {pillar === "all" ? "All Pillars" : pillar} ·{" "}
              {priority === "all" ? "All Priorities" : priority} ·{" "}
              {status === "all" ? "All Statuses" : status}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-3 text-center">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
            <p className="text-[11px] font-semibold uppercase text-slate-500">
              Total Tasks
            </p>
            <p className="text-lg font-bold text-slate-900">{summary.total}</p>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-2">
            <p className="text-[11px] font-semibold uppercase text-red-700">
              High
            </p>
            <p className="text-lg font-bold text-red-900">{summary.high}</p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
            <p className="text-[11px] font-semibold uppercase text-amber-700">
              Medium
            </p>
            <p className="text-lg font-bold text-amber-900">{summary.medium}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
            <p className="text-[11px] font-semibold uppercase text-slate-600">
              Low
            </p>
            <p className="text-lg font-bold text-slate-900">{summary.low}</p>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Preparing report...
        </div>
      ) : tasks.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">
          No tasks match the selected filters.
        </p>
      ) : (
        <div className="space-y-4">
          {tasks.map((task, idx) => (
            <section
              key={task.id}
              className="print-avoid-break rounded-xl border border-slate-300 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">
                      #{idx + 1}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${PRIORITY_BADGE[task.priority]}`}
                    >
                      {task.priority}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${PILLAR_BADGE[task.pillar]}`}
                    >
                      {task.pillar}
                    </span>
                    <span className="text-xs text-slate-500">
                      Impact: {Math.round(task.impactScore)}/100
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {task.title}
                  </h2>
                  <p className="text-xs text-slate-600">
                    <span className="font-semibold">{task.projectName}</span>
                    {task.pageUrl ? ` — ${task.pageUrl}` : ""}
                  </p>
                </div>
                <div className="shrink-0 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600">
                  [ ] Done
                </div>
              </div>

              <p className="mt-2.5 text-xs text-slate-700">
                {task.issueDetail}
              </p>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Current
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-700">
                    {task.currentValue || "(not set)"}
                  </p>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-indigo-700">
                    Suggested Implementation
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px] text-slate-800">
                    {wrapJsonLdIfNeeded(task.suggestedValue)}
                  </p>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16 text-sm text-slate-500">
          Loading report...
        </div>
      }
    >
      <ReportContent />
    </Suspense>
  );
}
