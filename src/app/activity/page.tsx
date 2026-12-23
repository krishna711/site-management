"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Loader2,
  MessageSquare,
  Printer,
  RefreshCw,
  User,
} from "lucide-react";

interface Project {
  id: number;
  name: string;
  domain: string;
}

interface ActivityTask {
  id: number;
  projectId: number;
  projectName: string | null;
  pageId: number;
  pageUrl: string | null;
  pillar: "SEO" | "AEO" | "GEO";
  priority: "high" | "medium" | "low";
  status: string;
  title: string;
  statusComment: string | null;
  updatedBy: string | null;
  impactScore: number;
  verifiedAt: string | null;
  updatedAt: string;
}

interface RecurringLog {
  id: number;
  recurringTaskId: number;
  projectId: number | null;
  projectName: string | null;
  title: string;
  completedBy: string;
  comment: string | null;
  dueDate: string;
  nextDueDate: string | null;
  completedAt: string;
}

const STATUS_BADGE: Record<string, string> = {
  in_progress:
    "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  implemented:
    "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  verified:
    "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300",
  failed:
    "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  dismissed:
    "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  open: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const PILLAR_BADGE: Record<string, string> = {
  SEO: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  AEO: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
  GEO: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
};

function todayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ActivityReportPage() {
  const [date, setDate] = useState(todayLocalDate);
  const [projectId, setProjectId] = useState("all");
  const [status, setStatus] = useState("all");
  const [userFilter, setUserFilter] = useState<string>("");
  const initializedUserRef = useRef(false);

  const [availableUsers, setAvailableUsers] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<ActivityTask[]>([]);
  const [recurringLogs, setRecurringLogs] = useState<RecurringLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    try {
      let activeUser = userFilter;
      if (!initializedUserRef.current) {
        const meRes = await fetch("/api/auth/me");
        if (meRes.ok) {
          const meJson = await meRes.json();
          if (meJson.username) {
            activeUser = meJson.username;
            setUserFilter(meJson.username);
          } else {
            activeUser = "all";
            setUserFilter("all");
          }
        } else {
          activeUser = "all";
          setUserFilter("all");
        }
        initializedUserRef.current = true;
      }

      const params = new URLSearchParams({ date });
      if (projectId !== "all") params.set("projectId", projectId);
      if (status !== "all") params.set("status", status);
      if (activeUser && activeUser !== "all") params.set("user", activeUser);

      const [projRes, actRes] = await Promise.all([
        fetch("/api/projects"),
        fetch(`/api/tasks/activity?${params.toString()}`),
      ]);

      const projJson = await projRes.json();
      const actJson = await actRes.json();
      setProjects(projJson.projects ?? []);
      setAvailableUsers(actJson.users ?? []);
      setTasks(actJson.tasks ?? []);
      setRecurringLogs(actJson.recurringLogs ?? []);
    } finally {
      setLoading(false);
    }
  }, [date, projectId, status, userFilter]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const counts = useMemo(() => {
    return {
      total: tasks.length + recurringLogs.length,
      implemented: tasks.filter((t) => t.status === "implemented").length,
      verified: tasks.filter((t) => t.status === "verified").length,
      dismissed: tasks.filter((t) => t.status === "dismissed").length,
    };
  }, [tasks, recurringLogs]);

  return (
    <div className="mx-auto w-[95%] py-8 lg:w-[80%]">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={loadActivity}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-base font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
          Daily Implementation &amp; Activity Report
        </h1>
        <p className="mt-1 text-base text-slate-600 dark:text-slate-400">
          Updates on {date} · User:{" "}
          <strong>{userFilter === "all" || !userFilter ? "All Users" : userFilter}</strong>
        </p>
      </header>

      {/* Filters */}
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <Calendar className="h-4 w-4 text-slate-500" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="bg-transparent outline-none"
          />
        </label>

        <select
          value={userFilter || "all"}
          onChange={(e) => setUserFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Users</option>
          {availableUsers.map((u) => (
            <option key={u} value={u}>
              User: {u}
            </option>
          ))}
        </select>

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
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
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Updates (Implemented / Verified / Dismissed)</option>
          <option value="implemented">Implemented</option>
          <option value="verified">Verified</option>
          <option value="dismissed">Dismissed</option>
          <option value="in_progress">In Progress</option>
          <option value="failed">Failed Verification</option>
        </select>
      </div>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-slate-500 dark:text-slate-400">
            Total Updated
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-white p-4 dark:border-indigo-900/60 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-indigo-700 dark:text-indigo-400">
            Implemented
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {counts.implemented}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/60 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-emerald-700 dark:text-emerald-400">
            Verified Live
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {counts.verified}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium uppercase text-slate-600 dark:text-slate-400">
            Dismissed
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
            {counts.dismissed}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-base text-slate-500 dark:text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading activity...
        </div>
      ) : tasks.length === 0 && recurringLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-base text-slate-600 dark:text-slate-400">
            No task updates recorded for {date}
            {userFilter && userFilter !== "all" ? ` by ${userFilter}` : ""}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {recurringLogs.map((log) => (
            <div
              key={`rec-${log.id}`}
              className="print-avoid-break rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm dark:border-indigo-900/70 dark:bg-indigo-950/20"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-indigo-100 px-2.5 py-0.5 text-sm font-semibold uppercase text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300">
                  Recurring Task Done
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <User className="h-3.5 w-3.5" />
                  {log.completedBy}
                </span>
                <span className="text-sm text-slate-500 dark:text-slate-400">
                  {new Date(log.completedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {log.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {log.projectName || "All Sites"}
                {log.nextDueDate ? ` · Next due: ${log.nextDueDate}` : ""}
              </p>
              {log.comment && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{log.comment}</span>
                </div>
              )}
            </div>
          ))}
          {tasks.map((task) => (
            <div
              key={task.id}
              className="print-avoid-break rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-sm font-semibold uppercase ${STATUS_BADGE[task.status] || STATUS_BADGE.open}`}
                    >
                      {task.status.replace("_", " ")}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-sm font-semibold ${PILLAR_BADGE[task.pillar]}`}
                    >
                      {task.pillar}
                    </span>
                    {task.updatedBy && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <User className="h-3.5 w-3.5" />
                        {task.updatedBy}
                      </span>
                    )}
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {new Date(task.updatedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {task.title}
                  </h2>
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
              </div>

              {task.statusComment && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{task.statusComment}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
