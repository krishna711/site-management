"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { wrapJsonLdIfNeeded } from "@/lib/format-schema";
import {
  Bell,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileDown,
  Globe,
  Layers,
  ListChecks,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Sun,
  Trash2,
  TrendingUp,
  Users,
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
  pagesCount: number;
  tasksCount: number;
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
  statusComment: string | null;
  impactScore: number;
  verifiedAt: string | null;
}

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900",
  medium:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900",
  low: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

const PILLAR_STYLES: Record<string, string> = {
  SEO: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  AEO: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
  GEO: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
};

const STATUS_STYLES: Record<string, string> = {
  open: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  in_progress:
    "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  implemented:
    "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  verified:
    "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300",
  failed:
    "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  dismissed:
    "bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-500",
};

export function DashboardClient() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Filters
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [pillarFilter, setPillarFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Add / Manage project modal state
  const [showAddProject, setShowAddProject] = useState(false);
  const [showManageSites, setShowManageSites] = useState(false);
  const [deletingProjectId, setDeletingProjectId] = useState<number | null>(
    null
  );
  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [newGsc, setNewGsc] = useState("");
  const [savingProject, setSavingProject] = useState(false);

  // Scan URL / List / Sitemap state
  const [scanMode, setScanMode] = useState<"single" | "list" | "sitemap">(
    "single"
  );
  const [scanProjectId, setScanProjectId] = useState<string>("");
  const [scanUrl, setScanUrl] = useState("");
  const [urlListText, setUrlListText] = useState("");
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [sitemapItems, setSitemapItems] = useState<
    { url: string; type: "page" | "post" | "cpt" | "other" }[]
  >([]);
  const [sitemapTypeFilter, setSitemapTypeFilter] = useState<
    "all" | "page" | "post" | "cpt"
  >("all");
  const [sitemapBatchSize, setSitemapBatchSize] = useState<
    "10" | "20" | "50" | "100" | "all"
  >("10");
  const [sitemapTotal, setSitemapTotal] = useState(0);
  const [sitemapTotalByType, setSitemapTotalByType] = useState<{
    all: number;
    page: number;
    post: number;
    cpt: number;
  }>({ all: 0, page: 0, post: 0, cpt: 0 });
  const [sitemapCursor, setSitemapCursor] = useState(0);
  const [loadingSitemap, setLoadingSitemap] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
    tasksCreated: number;
    failed: number;
    currentUrl?: string;
  } | null>(null);
  const stopBatchRef = useRef(false);

  // Per-task action states
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [pendingStatus, setPendingStatus] = useState<{
    taskId: number;
    status: TaskRow["status"];
    comment: string;
  } | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [groupByPage, setGroupByPage] = useState(false);
  const [expandedPages, setExpandedPages] = useState<Record<string, boolean>>(
    {}
  );
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [dueRecurring, setDueRecurring] = useState<{
    count: number;
    titles: string[];
  }>({ count: 0, titles: [] });
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        toolsMenuRef.current &&
        !toolsMenuRef.current.contains(e.target as Node)
      ) {
        setShowToolsMenu(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    fetch("/api/recurring-tasks")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json && typeof json.dueCount === "number") {
          setDueRecurring({
            count: json.dueCount,
            titles: json.dueTitles ?? [],
          });
        }
      })
      .catch(() => {
        // Ignore if table not yet pushed
      });
  }, []);

  useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"));
    try {
      const savedFilter = localStorage.getItem("seo_filter_project_id");
      if (savedFilter) setProjectFilter(savedFilter);
      const savedScan = localStorage.getItem("seo_scan_project_id");
      if (savedScan) setScanProjectId(savedScan);
      const savedGroup = localStorage.getItem("seo_group_by_page");
      if (savedGroup === "true") setGroupByPage(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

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

      if (projRes.status === 401 || taskRes.status === 401) {
        router.push("/login");
        return;
      }

      const projJson = await projRes.json();
      const taskJson = await taskRes.json();

      const loadedProjects: Project[] = projJson.projects ?? [];
      setProjects(loadedProjects);
      setTasks(taskJson.tasks ?? []);

      if (loadedProjects.length > 0) {
        const hasCurrentScan = loadedProjects.some(
          (p) => String(p.id) === scanProjectId
        );
        if (!hasCurrentScan) {
          let fallback = String(loadedProjects[0].id);
          try {
            const savedScan = localStorage.getItem("seo_scan_project_id");
            if (
              savedScan &&
              loadedProjects.some((p) => String(p.id) === savedScan)
            ) {
              fallback = savedScan;
            }
          } catch {
            // Ignore storage errors
          }
          setScanProjectId(fallback);
        }
      }
    } catch {
      setBanner({
        type: "err",
        text: "Failed to load data. Check your MySQL connection in .env.",
      });
    } finally {
      setLoading(false);
    }
  }, [
    projectFilter,
    pillarFilter,
    priorityFilter,
    statusFilter,
    scanProjectId,
    router,
  ]);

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

  const groupedPages = useMemo(() => {
    const priorityWeight: Record<string, number> = {
      high: 3,
      medium: 2,
      low: 1,
    };
    const map = new Map<
      string,
      {
        pageUrl: string;
        projectName: string | null;
        tasks: TaskRow[];
        maxImpact: number;
      }
    >();

    for (const task of tasks) {
      const key = task.pageUrl || `page-${task.pageId}`;
      const existing = map.get(key);
      if (existing) {
        existing.tasks.push(task);
        if (task.impactScore > existing.maxImpact) {
          existing.maxImpact = task.impactScore;
        }
      } else {
        map.set(key, {
          pageUrl: task.pageUrl || "(unknown URL)",
          projectName: task.projectName,
          tasks: [task],
          maxImpact: task.impactScore,
        });
      }
    }

    const groups = Array.from(map.values());
    for (const g of groups) {
      g.tasks.sort(
        (a, b) =>
          (priorityWeight[b.priority] ?? 0) -
            (priorityWeight[a.priority] ?? 0) ||
          b.impactScore - a.impactScore ||
          a.id - b.id
      );
    }
    return groups.sort((a, b) => a.pageUrl.localeCompare(b.pageUrl));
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
      const gscNote = json.gscConnected
        ? ` · GSC: ${json.gscClicks} clicks / ${json.gscImpressions} impr`
        : json.gscError
          ? ` · GSC: ${json.gscError}`
          : "";
      const verifiedNote =
        json.autoVerifiedCount > 0
          ? ` · ${json.autoVerifiedCount} auto-verified`
          : "";
      const skippedNote =
        json.skippedDuplicates > 0
          ? ` · ${json.skippedDuplicates} duplicates skipped`
          : "";
      setBanner({
        type: "ok",
        text: `Scanned ${json.url} (${json.source.toUpperCase()}) — created ${json.tasksCreated} tasks${verifiedNote}${skippedNote}${gscNote}.`,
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

  async function saveStatusWithComment(
    taskId: number,
    status: TaskRow["status"],
    comment: string
  ) {
    setSavingStatus(true);
    try {
      await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, comment }),
      });
      setPendingStatus(null);
      await loadData();
    } finally {
      setSavingStatus(false);
    }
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

  async function runBatchLoop(
    urlsToScan: string[],
    onUrlDone?: (scannedUrl: string) => void
  ) {
    if (!scanProjectId || urlsToScan.length === 0) return;
    setScanning(true);
    stopBatchRef.current = false;
    setBanner(null);

    let done = 0;
    let tasksCreated = 0;
    let failed = 0;
    let lastError = "";
    setBatchProgress({
      done: 0,
      total: urlsToScan.length,
      tasksCreated: 0,
      failed: 0,
      currentUrl: urlsToScan[0],
    });

    try {
      // Scan 2 URLs concurrently, one HTTP request per URL so progress updates live and never times out
      const concurrency = 2;
      for (let i = 0; i < urlsToScan.length; i += concurrency) {
        if (stopBatchRef.current) break;
        const chunk = urlsToScan.slice(i, i + concurrency);

        setBatchProgress({
          done,
          total: urlsToScan.length,
          tasksCreated,
          failed,
          currentUrl: chunk[0],
        });

        await Promise.all(
          chunk.map(async (url) => {
            try {
              const res = await fetch(`/api/projects/${scanProjectId}/scan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url, mode: "sync" }),
              });
              const json = await res.json();
              if (!res.ok) {
                failed++;
                lastError = json.error || `HTTP ${res.status}`;
              } else {
                tasksCreated += json.tasksCreated ?? 0;
              }
            } catch (err) {
              failed++;
              lastError = err instanceof Error ? err.message : "Request failed";
            } finally {
              done++;
              onUrlDone?.(url);
              setBatchProgress({
                done,
                total: urlsToScan.length,
                tasksCreated,
                failed,
                currentUrl: url,
              });
            }
          })
        );

        await loadData();
      }

      setBanner({
        type: failed > 0 && tasksCreated === 0 ? "err" : "ok",
        text: `Batch scan finished: ${done}/${urlsToScan.length} URLs processed, ${tasksCreated} tasks created${failed > 0 ? `, ${failed} failed (${lastError})` : ""}.`,
      });
    } finally {
      setScanning(false);
    }
  }

  const filteredSitemapUrls = useMemo(() => {
    if (sitemapTypeFilter === "all") return sitemapItems.map((i) => i.url);
    return sitemapItems
      .filter((i) => i.type === sitemapTypeFilter)
      .map((i) => i.url);
  }, [sitemapItems, sitemapTypeFilter]);

  const sitemapTypeCounts = useMemo(() => {
    return {
      all: sitemapItems.length,
      page: sitemapItems.filter((i) => i.type === "page").length,
      post: sitemapItems.filter((i) => i.type === "post").length,
      cpt: sitemapItems.filter((i) => i.type === "cpt").length,
    };
  }, [sitemapItems]);

  async function handleLoadSitemap(e: React.FormEvent) {
    e.preventDefault();
    if (!scanProjectId) return;
    setLoadingSitemap(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/projects/${scanProjectId}/sitemap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sitemapUrl: sitemapUrl.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load sitemap");
      const items: { url: string; type: "page" | "post" | "cpt" | "other" }[] =
        json.pendingItems ??
        (json.pendingUrls ?? json.urls ?? []).map((url: string) => ({
          url,
          type: "other" as const,
        }));
      const totalFound: number = json.totalFound ?? items.length;
      const alreadyScanned: number = json.alreadyScannedCount ?? 0;

      setSitemapItems(items);
      setSitemapTotal(totalFound);
      setSitemapTotalByType(
        json.totalByType ?? {
          all: totalFound,
          page: items.filter((i) => i.type === "page").length,
          post: items.filter((i) => i.type === "post").length,
          cpt: items.filter((i) => i.type === "cpt").length,
        }
      );
      setSitemapCursor(alreadyScanned);
      setSitemapUrl(json.sitemapUrl || sitemapUrl);
      setBanner({
        type: "ok",
        text: `Loaded ${totalFound} URLs from ${json.sitemapUrl} (${alreadyScanned} already scanned, ${items.length} remaining).`,
      });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Sitemap load failed",
      });
    } finally {
      setLoadingSitemap(false);
    }
  }

  async function handleScanUrlList(e: React.FormEvent) {
    e.preventDefault();
    const urls = Array.from(
      new Set(
        urlListText
          .split(/\r?\n/)
          .map((u) => u.trim())
          .filter((u) => u.startsWith("http://") || u.startsWith("https://"))
      )
    );
    if (urls.length === 0) {
      setBanner({
        type: "err",
        text: "Enter at least one valid http(s) URL (one per line).",
      });
      return;
    }
    await runBatchLoop(urls);
  }

  async function handleDeleteProject(project: Project) {
    const hasData = project.pagesCount > 0 || project.tasksCount > 0;
    if (
      hasData &&
      !window.confirm(
        `"${project.name}" has ${project.pagesCount} crawled pages and ${project.tasksCount} tasks. Delete it anyway?`
      )
    ) {
      return;
    }

    setDeletingProjectId(project.id);
    setBanner(null);
    try {
      const url = hasData
        ? `/api/projects/${project.id}?force=true`
        : `/api/projects/${project.id}`;
      const res = await fetch(url, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete site");
      if (scanProjectId === String(project.id)) setScanProjectId("");
      if (projectFilter === String(project.id)) setProjectFilter("all");
      setBanner({ type: "ok", text: `Deleted "${project.name}".` });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Delete failed",
      });
    } finally {
      setDeletingProjectId(null);
    }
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
    <div className="mx-auto w-[95%] py-8 lg:w-[80%]">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <a
          href="/"
          className="group inline-flex shrink-0 items-center gap-3 rounded-xl focus:outline-none"
          title="SEO · AEO · GEO Implementation Manager — Reload Dashboard"
          aria-label="SEO · AEO · GEO Implementation Manager"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-500 text-white shadow-md shadow-indigo-500/20 transition-transform group-hover:scale-105">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-7 w-7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 17l6-6 4 4 8-8" />
              <path d="M17 7h4v4" />
              <circle cx="9" cy="11" r="1.2" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <p className="hidden whitespace-nowrap text-sm text-slate-600 dark:text-slate-400 2xl:block">
            {projects.length} WordPress {projects.length === 1 ? "site" : "sites"}
          </p>
        </a>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            onClick={toggleTheme}
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
            <span>{darkMode ? "Light" : "Dark"}</span>
          </button>
          <Link
            href="/recurring-tasks"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ListChecks className="h-4 w-4" />
            <span>Tasks</span>
            {dueRecurring.count > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">
                {dueRecurring.count}
              </span>
            )}
          </Link>

          <div ref={toolsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowToolsMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>Reports &amp; Tools</span>
              <ChevronDown className="h-4 w-4" />
            </button>

            {showToolsMenu && (
              <div className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <Link
                  href="/activity"
                  onClick={() => setShowToolsMenu(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <CalendarCheck className="h-4 w-4 text-indigo-500" />
                  Activity Report
                </Link>
                <Link
                  href="/notes"
                  onClick={() => setShowToolsMenu(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <StickyNote className="h-4 w-4 text-amber-500" />
                  Notes
                </Link>
                <Link
                  href="/tracking"
                  onClick={() => setShowToolsMenu(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                  Rank &amp; GEO
                </Link>
              </div>
            )}
          </div>
          <Link
            href="/users"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Users className="h-4 w-4" />
            Users
          </Link>
          <button
            onClick={handleExportPdf}
            disabled={tasks.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileDown className="h-4 w-4" />
            Export PDF
          </button>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            onClick={() => setShowManageSites((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Globe className="h-4 w-4" />
            Manage Sites
          </button>
          <button
            onClick={() => setShowAddProject((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Add WordPress Site
          </button>
          <button
            onClick={handleLogout}
            title="Sign Out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {dueRecurring.count > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-base text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>{dueRecurring.count}</strong> recurring{" "}
              {dueRecurring.count === 1 ? "task is" : "tasks are"} due today or
              overdue
              {dueRecurring.titles.length > 0
                ? `: ${dueRecurring.titles.join(", ")}`
                : ""}
            </span>
          </div>
          <Link
            href="/recurring-tasks"
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-500"
          >
            Open Tasks
          </Link>
        </div>
      )}

      {banner && (
        <div
          className={`mb-6 flex items-center justify-between rounded-lg border px-4 py-3 text-base ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
          }`}
        >
          <span>{banner.text}</span>
          <button
            onClick={() => setBanner(null)}
            className="ml-4 text-sm font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add Site Form */}
      {showAddProject && (
        <form
          onSubmit={handleCreateProject}
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
            Add WordPress Site (SEOPress + WP Rocket)
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              required
              placeholder="Site Name (e.g. Client Blog)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <input
              required
              placeholder="Domain (e.g. example.com)"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <input
              placeholder="GSC Property (optional, e.g. sc-domain:example.com)"
              value={newGsc}
              onChange={(e) => setNewGsc(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddProject(false)}
              className="rounded-lg px-3.5 py-2 text-base text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProject}
              className="rounded-lg bg-slate-900 px-4 py-2 text-base font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              {savingProject ? "Saving..." : "Save Site"}
            </button>
          </div>
        </form>
      )}

      {/* Manage Sites Panel */}
      {showManageSites && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Manage WordPress Sites ({projects.length})
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Sites marked <strong>Empty (No data)</strong> have 0 crawled
                pages and 0 tasks and can be safely deleted.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManageSites(false)}
              className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {projects.map((p) => {
              const isEmpty = p.pagesCount === 0 && p.tasksCount === 0;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {p.name}
                      </span>
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        ({p.domain})
                      </span>
                      {isEmpty ? (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                          Empty (No data)
                        </span>
                      ) : (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {p.pagesCount} {p.pagesCount === 1 ? "page" : "pages"} ·{" "}
                          {p.tasksCount} {p.tasksCount === 1 ? "task" : "tasks"}
                        </span>
                      )}
                    </div>
                    {p.gscProperty && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        GSC: {p.gscProperty}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/projects/${p.id}/settings`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Settings className="h-4 w-4" />
                      Settings
                    </Link>
                    <button
                      type="button"
                      disabled={deletingProjectId === p.id}
                      onClick={() => handleDeleteProject(p)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${
                        isEmpty
                          ? "bg-rose-600 text-white hover:bg-rose-500"
                          : "border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      }`}
                    >
                      {deletingProjectId === p.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      {isEmpty ? "Delete Empty" : "Delete"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AI Page Audit: Single URL / URL List / XML Sitemap */}
      <div className="mb-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-base font-medium text-slate-700 dark:text-slate-200">
              <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <span>AI Site &amp; Page Audit</span>
            </div>
            <select
              value={scanProjectId}
              onChange={(e) => {
                const val = e.target.value;
                setScanProjectId(val);
                try {
                  localStorage.setItem("seo_scan_project_id", val);
                } catch {
                  // Ignore storage errors
                }
                setScanUrl("");
                setUrlListText("");
                setSitemapUrl("");
                setSitemapItems([]);
                setSitemapTotal(0);
                setSitemapTotalByType({ all: 0, page: 0, post: 0, cpt: 0 });
                setSitemapCursor(0);
                setBatchProgress(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {projects.length === 0 ? (
                <option value="">Add a site first</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.domain}){" "}
                    {p.pagesCount === 0 && p.tasksCount === 0
                      ? "[Empty]"
                      : `[${p.tasksCount} tasks]`}
                  </option>
                ))
              )}
            </select>
            {scanProjectId && (
              <Link
                href={`/projects/${scanProjectId}/settings`}
                title="Site Settings & Business Profile"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Settings className="h-4 w-4" />
                Site Settings
              </Link>
            )}
          </div>

          <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            {(
              [
                { id: "single", label: "Single URL" },
                { id: "list", label: "URL List" },
                { id: "sitemap", label: "XML Sitemap (10/batch)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScanMode(tab.id)}
                className={`rounded-md px-3 py-1 text-sm font-medium transition ${
                  scanMode === tab.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {scanMode === "single" && (
          <form
            onSubmit={handleScanUrl}
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <input
              type="url"
              required
              placeholder="https://example.com/target-page/"
              value={scanUrl}
              onChange={(e) => setScanUrl(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={scanning || projects.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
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
        )}

        {scanMode === "list" && (
          <form onSubmit={handleScanUrlList} className="space-y-3">
            <textarea
              rows={4}
              placeholder={"https://example.com/\nhttps://example.com/services/\nhttps://example.com/contact/"}
              value={urlListText}
              onChange={(e) => setUrlListText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-slate-500 dark:text-slate-400">
                Paste one URL per line. Automatically scans in batches of 10.
              </span>
              <div className="flex items-center gap-2">
                {scanning && (
                  <button
                    type="button"
                    onClick={() => {
                      stopBatchRef.current = true;
                    }}
                    className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                  >
                    Stop
                  </button>
                )}
                <button
                  type="submit"
                  disabled={scanning || projects.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {scanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Scanning Batch...
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Scan URL List (10/batch)
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        {scanMode === "sitemap" && (
          <div className="space-y-3">
            <form
              onSubmit={handleLoadSitemap}
              className="flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <input
                type="url"
                placeholder="Optional: https://example.com/sitemaps.xml (leave blank to auto-detect)"
                value={sitemapUrl}
                onChange={(e) => setSitemapUrl(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={loadingSitemap || scanning || projects.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {loadingSitemap ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading Sitemap...
                  </>
                ) : (
                  "Load Sitemap"
                )}
              </button>
            </form>

            {sitemapTotal > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="text-sm text-slate-700 dark:text-slate-300">
                  {sitemapTypeFilter === "all" ? (
                    <>
                      Found <strong>{sitemapTotal}</strong> URLs · Scanned{" "}
                      <strong>{sitemapCursor}</strong> / {sitemapTotal} (
                      <strong>{sitemapItems.length}</strong> left)
                    </>
                  ) : (
                    (() => {
                      const totalForType =
                        sitemapTotalByType[sitemapTypeFilter] || 0;
                      const leftForType = sitemapTypeCounts[sitemapTypeFilter];
                      const scannedForType = Math.max(
                        0,
                        totalForType - leftForType
                      );
                      const label =
                        sitemapTypeFilter === "page"
                          ? "Pages"
                          : sitemapTypeFilter === "post"
                            ? "Posts"
                            : "Custom Post Types";
                      return (
                        <>
                          {label}: Scanned <strong>{scannedForType}</strong> /{" "}
                          {totalForType} (<strong>{leftForType}</strong> left) ·
                          Total Sitemap: {sitemapCursor}/{sitemapTotal}
                        </>
                      );
                    })()
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sitemapTypeFilter}
                    onChange={(e) =>
                      setSitemapTypeFilter(
                        e.target.value as "all" | "page" | "post" | "cpt"
                      )
                    }
                    disabled={scanning}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="all">
                      All Content ({sitemapTypeCounts.all} /{" "}
                      {sitemapTotalByType.all} left)
                    </option>
                    <option value="page">
                      Pages Only ({sitemapTypeCounts.page} /{" "}
                      {sitemapTotalByType.page} left)
                    </option>
                    <option value="post">
                      Posts Only ({sitemapTypeCounts.post} /{" "}
                      {sitemapTotalByType.post} left)
                    </option>
                    <option value="cpt">
                      Custom Post Types ({sitemapTypeCounts.cpt} /{" "}
                      {sitemapTotalByType.cpt} left)
                    </option>
                  </select>

                  <select
                    value={sitemapBatchSize}
                    onChange={(e) =>
                      setSitemapBatchSize(
                        e.target.value as "10" | "20" | "50" | "100" | "all"
                      )
                    }
                    disabled={scanning}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="10">Batch: 10</option>
                    <option value="20">Batch: 20</option>
                    <option value="50">Batch: 50</option>
                    <option value="100">Batch: 100</option>
                    <option value="all">Batch: All</option>
                  </select>

                  {scanning && (
                    <button
                      type="button"
                      onClick={() => {
                        stopBatchRef.current = true;
                      }}
                      className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                    >
                      Stop
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={scanning || filteredSitemapUrls.length === 0}
                    onClick={() => {
                      const batchUrls =
                        sitemapBatchSize === "all"
                          ? filteredSitemapUrls
                          : filteredSitemapUrls.slice(
                              0,
                              Number(sitemapBatchSize)
                            );
                      runBatchLoop(batchUrls, (scannedUrl) => {
                        setSitemapItems((prev) =>
                          prev.filter((item) => item.url !== scannedUrl)
                        );
                        setSitemapCursor((c) => c + 1);
                      });
                    }}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {sitemapBatchSize === "all"
                      ? `Scan All (${filteredSitemapUrls.length})`
                      : `Scan Next ${Math.min(Number(sitemapBatchSize), filteredSitemapUrls.length)}`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {batchProgress && (
          <div className="mt-3 space-y-1.5">
            <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span>
                Batch progress: {batchProgress.done} / {batchProgress.total} URLs
                {scanning && batchProgress.currentUrl
                  ? ` · Scanning: ${batchProgress.currentUrl}`
                  : ""}
              </span>
              <span>
                {batchProgress.tasksCreated} tasks created
                {batchProgress.failed > 0 ? ` · ${batchProgress.failed} failed` : ""}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full bg-indigo-600 transition-all"
                style={{
                  width: `${Math.round((batchProgress.done / Math.max(batchProgress.total, 1)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-red-200 bg-white p-4 dark:border-red-900/60 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-red-700 dark:text-red-400">
            High Priority Open
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {stats.high}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-4 dark:border-amber-900/60 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-amber-700 dark:text-amber-400">
            Medium Priority Open
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {stats.medium}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-slate-600 dark:text-slate-400">
            Low Priority Open
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {stats.low}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/60 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-emerald-700 dark:text-emerald-400">
            Verified Live
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {stats.verified}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <select
          value={projectFilter}
          onChange={(e) => {
            const val = e.target.value;
            setProjectFilter(val);
            try {
              localStorage.setItem("seo_filter_project_id", val);
            } catch {
              // Ignore storage errors
            }
          }}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Pillars (SEO / AEO / GEO)</option>
          <option value="SEO">SEO</option>
          <option value="AEO">AEO</option>
          <option value="GEO">GEO</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="implemented">Implemented</option>
          <option value="verified">Verified</option>
          <option value="failed">Failed Verification</option>
          <option value="dismissed">Dismissed</option>
        </select>

        <button
          type="button"
          onClick={() => {
            const next = !groupByPage;
            setGroupByPage(next);
            try {
              localStorage.setItem("seo_group_by_page", String(next));
            } catch {
              // Ignore storage errors
            }
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
            groupByPage
              ? "border-indigo-600 bg-indigo-600 text-white"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <Layers className="h-4 w-4" />
          Group by Page
        </button>

        {groupByPage && groupedPages.length > 0 && (() => {
          const allExpanded = groupedPages.every(
            (g) => Boolean(expandedPages[g.pageUrl])
          );
          return (
            <button
              type="button"
              onClick={() => {
                if (allExpanded) {
                  setExpandedPages({});
                } else {
                  const next: Record<string, boolean> = {};
                  for (const g of groupedPages) next[g.pageUrl] = true;
                  setExpandedPages(next);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {allExpanded ? (
                <>
                  <ChevronRight className="h-4 w-4" />
                  Collapse All
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  Expand All
                </>
              )}
            </button>
          );
        })()}

        <button
          type="button"
          onClick={async () => {
            const res = await fetch("/api/tasks/deduplicate", {
              method: "POST",
            });
            const json = await res.json();
            if (res.ok) {
              setBanner({
                type: "ok",
                text: `Removed ${json.removed} duplicate tasks.`,
              });
              await loadData();
            }
          }}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Clean Duplicates
        </button>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-base text-slate-500 dark:text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading tasks...
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Globe className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            No tasks yet
          </h3>
          <p className="mt-1 text-base text-slate-500 dark:text-slate-400">
            Add one of your WordPress sites and scan a URL above to generate
            prioritized SEO, AEO, and GEO implementation tasks.
          </p>
        </div>
      ) : groupByPage ? (
        <div className="space-y-6">
          {groupedPages.map((group) => {
            const isCollapsed = !expandedPages[group.pageUrl];
            const highCount = group.tasks.filter(
              (t) => t.priority === "high"
            ).length;
            const medCount = group.tasks.filter(
              (t) => t.priority === "medium"
            ).length;
            const lowCount = group.tasks.filter(
              (t) => t.priority === "low"
            ).length;

            return (
              <section
                key={group.pageUrl}
                className="overflow-hidden rounded-xl border border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/50"
              >
                <div
                  onClick={() =>
                    setExpandedPages((prev) => ({
                      ...prev,
                      [group.pageUrl]: !prev[group.pageUrl],
                    }))
                  }
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-5 w-5 shrink-0 text-slate-500" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {group.projectName && (
                          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                            {group.projectName}
                          </span>
                        )}
                        <a
                          href={group.pageUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 break-all text-base font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {group.pageUrl}
                          <ExternalLink className="h-4 w-4 shrink-0" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    {highCount > 0 && (
                      <span className="rounded-md bg-red-100 px-2 py-1 text-red-800 dark:bg-red-950/60 dark:text-red-300">
                        {highCount} High
                      </span>
                    )}
                    {medCount > 0 && (
                      <span className="rounded-md bg-amber-100 px-2 py-1 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {medCount} Medium
                      </span>
                    )}
                    {lowCount > 0 && (
                      <span className="rounded-md bg-slate-200 px-2 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {lowCount} Low
                      </span>
                    )}
                    <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {group.tasks.length}{" "}
                      {group.tasks.length === 1 ? "task" : "tasks"}
                    </span>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="space-y-4 p-4">
                    {group.tasks.map((task) => renderTaskCard(task))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => renderTaskCard(task))}
        </div>
      )}
    </div>
  );

  function renderTaskCard(task: TaskRow) {
    return (
            <div
              key={task.id}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-sm font-semibold uppercase ${PRIORITY_STYLES[task.priority]}`}
                    >
                      {task.priority}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-sm font-semibold ${PILLAR_STYLES[task.pillar]}`}
                    >
                      {task.pillar}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-sm font-medium ${STATUS_STYLES[task.status]}`}
                    >
                      {task.status.replace("_", " ")}
                    </span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      Impact: {Math.round(task.impactScore)}/100
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {task.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {task.projectName}
                    </span>
                    {task.pageUrl && (
                      <a
                        href={task.pageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {task.pageUrl}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={
                      pendingStatus?.taskId === task.id
                        ? pendingStatus.status
                        : task.status
                    }
                    onChange={(e) =>
                      setPendingStatus({
                        taskId: task.id,
                        status: e.target.value as TaskRow["status"],
                        comment: task.statusComment ?? "",
                      })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {verifyingId === task.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : task.status === "verified" ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : task.status === "failed" ? (
                      <XCircle className="h-4 w-4" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    Verify Live
                  </button>

                  {task.status !== "verified" && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingStatus({
                          taskId: task.id,
                          status: "verified",
                          comment: task.statusComment ?? "",
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                    >
                      Manual Verify
                    </button>
                  )}
                </div>
              </div>

              {pendingStatus?.taskId === task.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveStatusWithComment(
                      task.id,
                      pendingStatus.status,
                      pendingStatus.comment
                    );
                  }}
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/30"
                >
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Set to <strong>{pendingStatus.status.replace("_", " ")}</strong>:
                  </span>
                  <input
                    type="text"
                    placeholder={
                      pendingStatus.status === "verified"
                        ? "Why manual verification was required (optional)..."
                        : pendingStatus.status === "dismissed"
                          ? "Why this task was dismissed (optional)..."
                          : "Optional comment (e.g. what changed)..."
                    }
                    value={pendingStatus.comment}
                    onChange={(e) =>
                      setPendingStatus({
                        ...pendingStatus,
                        comment: e.target.value,
                      })
                    }
                    className="min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={savingStatus}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600"
                  >
                    {savingStatus ? "Saving..." : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingStatus(null)}
                    className="rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-200/60 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {task.statusComment && pendingStatus?.taskId !== task.id && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{task.statusComment}</span>
                </div>
              )}

              <p className="mt-3 text-base text-slate-700 dark:text-slate-300">
                {task.issueDetail}
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/70">
                  <p className="text-sm font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Current
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-base text-slate-700 dark:text-slate-200">
                    {task.currentValue || "(not set)"}
                  </p>
                </div>
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/40">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold uppercase text-indigo-700 dark:text-indigo-300">
                      AI Suggested Change
                    </p>
                    <button
                      onClick={() =>
                        handleCopy(
                          task.id,
                          wrapJsonLdIfNeeded(task.suggestedValue)
                        )
                      }
                      className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-100"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedId === task.id ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-base text-slate-800 dark:text-slate-100">
                    {wrapJsonLdIfNeeded(task.suggestedValue)}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                Verification Rule:{" "}
                <code className="rounded bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {task.verificationRuleJson.type}
                  {task.verificationRuleJson.expected
                    ? ` ("${task.verificationRuleJson.expected}")`
                    : ""}
                </code>
              </p>
            </div>
    );
  }
}
