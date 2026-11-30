"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  FileDown,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";

interface Project {
  id: number;
  name: string;
  domain: string;
  wpUrl: string | null;
  gscProperty: string | null;
  seoPlugin: string;
  hasWpRocket: boolean;
}

interface TaskRow {
  id: number;
  projectId: number;
  projectName: string | null;
  pageId: number;
  pageUrl: string | null;
  pillar: "SEO" | "AEO" | "GEO";
  priority: "high" | "medium" | "low";
  status:
    | "open"
    | "in_progress"
    | "implemented"
    | "verified"
    | "failed"
    | "dismissed";
  title: string;
  issueDetail: string;
  currentValue: string | null;
  suggestedValue: string;
  verificationRuleJson: { type: string; expected?: string };
  impactScore: number;
  verifiedAt: string | null;
}

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-red-100 text-red-800 border-red-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

const PILLAR_STYLES: Record<string, string> = {
  SEO: "bg-blue-100 text-blue-800",
  AEO: "bg-purple-100 text-purple-800",
  GEO: "bg-emerald-100 text-emerald-800",
};

const STATUS_STYLES: Record<string, string> = {
  open: "bg-slate-100 text-slate-700",
  in_progress: "bg-sky-100 text-sky-800",
  implemented: "bg-indigo-100 text-indigo-800",
  verified: "bg-green-100 text-green-800",
  failed: "bg-rose-100 text-rose-800",
  dismissed: "bg-gray-100 text-gray-500",
};

export function DashboardClient() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Filters
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [pillarFilter, setPillarFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Add project modal state
  const [showAddProject, setShowAddProject] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [newGsc, setNewGsc] = useState("");
  const [savingProject, setSavingProject] = useState(false);

  // Scan URL state
  const [scanProjectId, setScanProjectId] = useState<string>("");
  const [scanUrl, setScanUrl] = useState("");
  const [scanning, setScanning] = useState(false);

  // Per-task action states
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (pillarFilter !== "all") params.set("pillar", pillarFilter);
      if (priorityFilter !== "all") params.set("priority", priorityFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const [projRes, taskRes] = await Promise.all([
        fetch("/api/projects"),
        fetch(`/api/tasks?${params.toString()}`),
      ]);

      const projJson = await projRes.json();
      const taskJson = await taskRes.json();

      const loadedProjects: Project[] = projJson.projects ?? [];
      setProjects(loadedProjects);
      setTasks(taskJson.tasks ?? []);

      if (loadedProjects.length > 0 && !scanProjectId) {
        setScanProjectId(String(loadedProjects[0].id));
      }
    } catch {
      setBanner({
        type: "err",
        text: "Failed to load data. Check your MySQL connection in .env.",
      });
    } finally {
      setLoading(false);
    }
  }, [projectFilter, pillarFilter, priorityFilter, statusFilter, scanProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const open = tasks.filter(
      (t) => t.status === "open" || t.status === "in_progress"
    );
    return {
      high: open.filter((t) => t.priority === "high").length,
      medium: open.filter((t) => t.priority === "medium").length,
      low: open.filter((t) => t.priority === "low").length,
      verified: tasks.filter((t) => t.status === "verified").length,
    };
  }, [tasks]);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setSavingProject(true);
    setBanner(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          domain: newDomain,
          gscProperty: newGsc,
          seoPlugin: "seopress",
          hasWpRocket: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add site");
      setNewName("");
      setNewDomain("");
      setNewGsc("");
      setShowAddProject(false);
      setScanProjectId(String(json.id));
      setBanner({ type: "ok", text: "WordPress site added." });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Error adding site",
      });
    } finally {
      setSavingProject(false);
    }
  }

  async function handleScanUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!scanProjectId || !scanUrl) return;
    setScanning(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/projects/${scanProjectId}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: scanUrl, mode: "sync" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Scan failed");
      setBanner({
        type: "ok",
        text: `Scanned ${json.url} (${json.source.toUpperCase()}) — created ${json.tasksCreated} tasks.`,
      });
      setScanUrl("");
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Scan failed",
      });
    } finally {
      setScanning(false);
    }
  }

  async function handleStatusChange(taskId: number, status: TaskRow["status"]) {
    await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadData();
  }

  async function handleVerify(taskId: number) {
    setVerifyingId(taskId);
    setBanner(null);
    try {
      const res = await fetch(`/api/tasks/${taskId}/verify`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Verification error");
      setBanner({
        type: json.passed ? "ok" : "err",
        text: `Task #${taskId}: ${json.notes} (Observed: ${json.observedValue})`,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Verification failed",
      });
    } finally {
      setVerifyingId(null);
    }
  }

  function handleCopy(taskId: number, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(taskId);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function handleExportPdf() {
    const params = new URLSearchParams();
    if (projectFilter !== "all") params.set("projectId", projectFilter);
    if (pillarFilter !== "all") params.set("pillar", pillarFilter);
    if (priorityFilter !== "all") params.set("priority", priorityFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    window.open(`/report?${params.toString()}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            SEO · AEO · GEO Implementation Manager
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {projects.length} WordPress {projects.length === 1 ? "site" : "sites"} ·
            AI-grounded suggestions &amp; live implementation verification
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportPdf}
            disabled={tasks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            Export PDF
          </button>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            onClick={() => setShowAddProject((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add WordPress Site
          </button>
        </div>
      </header>

      {banner && (
        <div
          className={`mb-6 flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <span>{banner.text}</span>
          <button
            onClick={() => setBanner(null)}
            className="ml-4 text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add Site Form */}
      {showAddProject && (
        <form
          onSubmit={handleCreateProject}
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="mb-4 text-base font-semibold text-slate-900">
            Add WordPress Site (SEOPress + WP Rocket)
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              required
              placeholder="Site Name (e.g. Client Blog)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Domain (e.g. example.com)"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="GSC Property (optional, e.g. sc-domain:example.com)"
              value={newGsc}
              onChange={(e) => setNewGsc(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddProject(false)}
              className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProject}
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {savingProject ? "Saving..." : "Save Site"}
            </button>
          </div>
        </form>
      )}

      {/* Quick Scan & AI Audit Bar */}
      <form
        onSubmit={handleScanUrl}
        className="mb-8 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          <span>AI Page Audit:</span>
        </div>
        <select
          value={scanProjectId}
          onChange={(e) => setScanProjectId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          {projects.length === 0 ? (
            <option value="">Add a site first</option>
          ) : (
            projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.domain})
              </option>
            ))
          )}
        </select>
        <input
          type="url"
          required
          placeholder="https://example.com/target-page/"
          value={scanUrl}
          onChange={(e) => setScanUrl(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={scanning || projects.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {scanning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Scanning &amp; Auditing...
            </>
          ) : (
            <>
              <Search className="h-4 w-4" />
              Scan &amp; Suggest Tasks
            </>
          )}
        </button>
      </form>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-red-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-red-700">
            High Priority Open
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.high}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-amber-700">
            Medium Priority Open
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.medium}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-slate-600">
            Low Priority Open
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.low}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-emerald-700">
            Verified Live
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {stats.verified}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={pillarFilter}
          onChange={(e) => setPillarFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Pillars (SEO / AEO / GEO)</option>
          <option value="SEO">SEO</option>
          <option value="AEO">AEO</option>
          <option value="GEO">GEO</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="implemented">Implemented</option>
          <option value="verified">Verified</option>
          <option value="failed">Failed Verification</option>
        </select>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading tasks...
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Globe className="mx-auto h-8 w-8 text-slate-400" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No tasks yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Add one of your WordPress sites and scan a URL above to generate
            prioritized SEO, AEO, and GEO implementation tasks.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold uppercase ${PRIORITY_STYLES[task.priority]}`}
                    >
                      {task.priority}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${PILLAR_STYLES[task.pillar]}`}
                    >
                      {task.pillar}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[task.status]}`}
                    >
                      {task.status.replace("_", " ")}
                    </span>
                    <span className="text-xs text-slate-500">
                      Impact: {Math.round(task.impactScore)}/100
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {task.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      {task.projectName}
                    </span>
                    {task.pageUrl && (
                      <a
                        href={task.pageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                      >
                        {task.pageUrl}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={task.status}
                    onChange={(e) =>
                      handleStatusChange(
                        task.id,
                        e.target.value as TaskRow["status"]
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="implemented">Implemented</option>
                    <option value="verified">Verified</option>
                    <option value="failed">Failed</option>
                    <option value="dismissed">Dismissed</option>
                  </select>

                  <button
                    onClick={() => handleVerify(task.id)}
                    disabled={verifyingId === task.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {verifyingId === task.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : task.status === "verified" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : task.status === "failed" ? (
                      <XCircle className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    Verify Live
                  </button>
                </div>
              </div>

              <p className="mt-3 text-sm text-slate-700">{task.issueDetail}</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Current
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">
                    {task.currentValue || "(not set)"}
                  </p>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase text-indigo-700">
                      AI Suggested Change
                    </p>
                    <button
                      onClick={() => handleCopy(task.id, task.suggestedValue)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-900"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === task.id ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-slate-800">
                    {task.suggestedValue}
                  </p>
                </div>
              </div>

              <p className="mt-2 text-xs text-slate-500">
                Verification Rule:{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                  {task.verificationRuleJson.type}
                  {task.verificationRuleJson.expected
                    ? ` ("${task.verificationRuleJson.expected}")`
                    : ""}
                </code>
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
